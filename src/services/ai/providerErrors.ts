const IMAGE_UNSUPPORTED_PATTERNS = [
  'does not support image',
  'doesn\'t support image',
  'image input',
  'image_url',
  'images are not supported',
  'not support image',
  'cannot read image',
  "can't read image",
  'cannot read "',
  'no ability to process images',
  'multimodal capability',
  'vision is not',
  'input_image',
  'unsupported content type'
];

const TEXT_ONLY_MODEL_PATTERNS = [
  /^gpt-3\.5/i,
  /^o1-mini/i,
  /^o1-preview/i,
  /^o3-mini/i,
  /^deepseek-chat/i,
  /^deepseek-r1/i,
  /^deepseek-reasoner/i,
  /-coder/i,
  /^codestral/i,
  /^ministral/i,
  /^phi-3/i,
  /^phi-4/i
];

export function isImageUnsupportedMessage(message: string): boolean {
  const lower = message.toLowerCase();
  return IMAGE_UNSUPPORTED_PATTERNS.some(p => lower.includes(p));
}

export function modelLikelyTextOnly(model?: string): boolean {
  if (!model) return false;
  return TEXT_ONLY_MODEL_PATTERNS.some(p => p.test(model));
}

export function humanizeProviderError(
  err: unknown,
  context?: { hadImages?: boolean; modelName?: string }
): Error {
  const original = err instanceof Error ? err.message : String(err || 'Unknown error.');
  const model = context?.modelName || 'This model';

  if (context?.hadImages && isImageUnsupportedMessage(original)) {
    return new Error(
      `${model} can't read images — it's a text-only model.\n\n` +
        `To continue, either:\n` +
        `• Remove the attachment(s) and send text only, or\n` +
        `• Switch to a vision-capable model (GPT-4o, Claude, Gemini, Llama Vision, ox-alpha…) in Settings → AI Providers.\n\n` +
        `Provider said: ${original}`
    );
  }

  return err instanceof Error ? err : new Error(original);
}
