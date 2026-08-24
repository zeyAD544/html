import { ChatAttachment } from '../../types/ai';

// Vision media pipeline: normalize any image into a compact data URL the
// providers can consume, and capture live screenshots via getDisplayMedia.

const MAX_DIMENSION = 1568;
const JPEG_QUALITY = 0.85;
const RAW_KEEP_LIMIT = 400 * 1024;

export const SUPPORTED_IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image.'));
    img.src = src;
  });
}

async function fileToDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

// Downscale huge screenshots and re-encode heavy images to keep requests small
async function normalizeDataUrl(dataUrl: string): Promise<string> {
  const img = await loadImage(dataUrl);
  const needsResize = Math.max(img.width, img.height) > MAX_DIMENSION;
  const tooHeavy = dataUrl.length > RAW_KEEP_LIMIT;

  if (!needsResize && !tooHeavy) return dataUrl;

  const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return dataUrl;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', JPEG_QUALITY);
}

export async function createAttachment(blob: File | Blob, name?: string): Promise<ChatAttachment> {
  if (blob.type && !SUPPORTED_IMAGE_MIME.has(blob.type)) {
    throw new Error(`Unsupported media type: ${blob.type}. Images only for now.`);
  }
  const raw = await fileToDataUrl(blob);
  const dataUrl = await normalizeDataUrl(raw);
  return {
    id: 'att_' + Math.random().toString(36).substring(2, 9),
    name: name || ('name' in blob ? blob.name : '') || 'image.png',
    mimeType: dataUrl.startsWith('data:image/jpeg') ? 'image/jpeg' : blob.type || 'image/png',
    dataUrl
  };
}

export async function attachmentsFromFiles(files: FileList | File[]): Promise<ChatAttachment[]> {
  const list = Array.from(files).slice(0, 4);
  const out: ChatAttachment[] = [];
  for (const f of list) {
    try {
      out.push(await createAttachment(f));
    } catch (e) {
      console.warn('Skipping attachment:', e);
    }
  }
  return out;
}

// Capture a frame of any screen/window/tab the user picks.
export async function captureScreenAttachment(): Promise<ChatAttachment> {
  if (!navigator.mediaDevices?.getDisplayMedia) {
    throw new Error('Screen capture is not supported in this browser.');
  }

  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: true,
    audio: false
  });

  try {
    const track = stream.getVideoTracks()[0];
    const video = document.createElement('video');
    video.srcObject = stream;
    video.muted = true;

    await new Promise<void>(resolve => {
      video.onloadedmetadata = () => resolve();
    });
    await video.play();

    // Give the compositor a beat so we don't grab a black frame
    await new Promise(r => setTimeout(r, 250));

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable.');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    track.stop();
    const dataUrl = await normalizeDataUrl(canvas.toDataURL('image/png'));
    return {
      id: 'att_' + Math.random().toString(36).substring(2, 9),
      name: `screenshot-${new Date().toISOString().slice(11, 19).replaceAll(':', '-')}.png`,
      mimeType: 'image/jpeg',
      dataUrl
    };
  } finally {
    stream.getTracks().forEach(t => t.stop());
  }
}

export function stripDataUrlPrefix(dataUrl: string): string {
  const idx = dataUrl.indexOf(',');
  return idx >= 0 ? dataUrl.slice(idx + 1) : dataUrl;
}
