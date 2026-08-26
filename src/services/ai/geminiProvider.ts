import { AIProviderConfig, AIStreamCallbacks, ChatMessage } from '../../types/ai';
import { harvestUsage } from './caveman';
import { stripDataUrlPrefix } from '../media/mediaService';

export async function streamGemini(
  config: AIProviderConfig,
  messages: ChatMessage[],
  systemPrompt: string,
  callbacks: AIStreamCallbacks,
  signal?: AbortSignal
): Promise<void> {
  const model = config.selectedModel || 'gemini-2.0-flash';
  const apiKey = config.apiKey;

  if (!apiKey) {
    throw new Error('Google Gemini API Key is required. Please set it in Settings.');
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse&key=${apiKey}`;

  // Format Gemini contents
  const contents: any[] = [];
  
  for (const m of messages) {
    const images = (m.attachments || []).filter(a => a.mimeType !== 'image/svg+xml');
    const parts: any[] = [];

    for (const a of images) {
      parts.push({
        inline_data: { mime_type: a.mimeType, data: stripDataUrlPrefix(a.dataUrl) }
      });
    }
    if (m.content) parts.push({ text: m.content });

    contents.push({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: parts.length > 0 ? parts : [{ text: '' }]
    });
  }

  const payload: any = {
    contents,
    systemInstruction: {
      parts: [{ text: systemPrompt }]
    },
    generationConfig: {
      temperature: 0.3
    }
  };

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      signal,
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorText = await response.text();
      let errorMsg = `HTTP ${response.status}: ${response.statusText}`;
      try {
        const errorJson = JSON.parse(errorText);
        errorMsg = errorJson.error?.message || errorMsg;
      } catch {
        if (errorText) errorMsg = errorText;
      }
      throw new Error(errorMsg);
    }

    if (!response.body) {
      throw new Error('ReadableStream not supported on response body.');
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let fullText = '';
    let buffer = '';
    let lastUsage: { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number } | null = null;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith(':')) continue;

        if (trimmed.startsWith('data: ')) {
          try {
            const json = JSON.parse(trimmed.slice(6));
            // Caveman: every chunk carries usageMetadata — keep the latest
            if (json.usageMetadata) {
              lastUsage = json.usageMetadata;
            }
            const candidate = json.candidates?.[0];
            const textPart = candidate?.content?.parts?.[0]?.text || '';
            if (textPart) {
              fullText += textPart;
              callbacks.onChunk(textPart);
            }
          } catch {
            // Ignore parse errors on incomplete SSE JSON
          }
        }
      }
    }

    harvestUsage(callbacks, {
      inputTokens: lastUsage?.promptTokenCount,
      outputTokens: lastUsage?.candidatesTokenCount,
      totalTokens: lastUsage?.totalTokenCount,
    }, 'gemini/sse');

    callbacks.onDone(fullText);
  } catch (error: any) {
    if (error.name === 'AbortError') {
      callbacks.onDone('');
      return;
    }
    callbacks.onError(error);
  }
}

export async function testGeminiConnection(config: AIProviderConfig): Promise<{ success: boolean; message: string }> {
  try {
    if (!config.apiKey) return { success: false, message: 'API key is missing.' };
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models?key=${config.apiKey}`;
    const res = await fetch(endpoint);
    if (res.ok) {
      return { success: true, message: 'Connected to Gemini API successfully!' };
    }
    const err = await res.json();
    return { success: false, message: err.error?.message || 'Connection failed' };
  } catch (err: any) {
    return { success: false, message: err.message || 'Connection failed' };
  }
}
