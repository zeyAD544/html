import { AIProviderConfig, AIStreamCallbacks, ChatMessage } from '../../types/ai';
import { harvestUsage } from './caveman';
import { stripDataUrlPrefix } from '../media/mediaService';

const ANTHROPIC_IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp']);

export async function streamAnthropic(
  config: AIProviderConfig,
  messages: ChatMessage[],
  systemPrompt: string,
  callbacks: AIStreamCallbacks,
  signal?: AbortSignal
): Promise<void> {
  // Build token list for multi-key fallback
  const tokens: string[] = config.apiTokens?.length
    ? config.apiTokens
    : (config.apiKey ? [config.apiKey] : []);
  if (tokens.length === 0) {
    throw new Error('Anthropic API Key is required. Please set it in Settings.');
  }

  const endpoint = `${config.baseUrl.replace(/\/$/, '')}/messages`;

  const formattedMessages = messages
    .filter(m => m.role === 'user' || m.role === 'assistant')
    .map(m => {
      const images = (m.attachments || []).filter(a => ANTHROPIC_IMAGE_MIME.has(a.mimeType));
      if (m.role === 'user' && images.length > 0) {
        return {
          role: m.role,
          content: [
            ...images.map(a => ({
              type: 'image',
              source: { type: 'base64', media_type: a.mimeType, data: stripDataUrlPrefix(a.dataUrl) }
            })),
            ...(m.content ? [{ type: 'text', text: m.content }] : [])
          ]
        };
      }
      return { role: m.role, content: m.content };
    });

  // Try each token in order until one succeeds (multi-key fallback)
  const MAX_KEY_ATTEMPTS = tokens.length;
  let lastError: Error | null = null;
  for (let keyIdx = 0; keyIdx < MAX_KEY_ATTEMPTS; keyIdx++) {
    const currentKey = tokens[keyIdx];
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': currentKey,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        signal,
        body: JSON.stringify({
          model: config.selectedModel || 'claude-3-7-sonnet-20250219',
          system: systemPrompt,
          messages: formattedMessages,
          max_tokens: 4096,
          stream: true,
          temperature: 0.3,
        }),
      });

      if (!response.ok) {
        const isAuth = response.status === 401 || response.status === 403;
        if (isAuth && keyIdx + 1 < tokens.length) {
          // Auth failed — try next token
          lastError = new Error(`Token ${keyIdx + 1} auth failed, trying next...`);
          continue;
        }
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
      let inputTokens: number | undefined;
      let outputTokens: number | undefined;
      let usageReported = false;
      const reportUsage = () => {
        if (!usageReported) {
          usageReported = true;
          harvestUsage(callbacks, { inputTokens, outputTokens }, 'anthropic/sse');
        }
      };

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
              if (json.type === 'message_start') {
                inputTokens = json.message?.usage?.input_tokens ?? inputTokens;
              } else if (json.type === 'message_delta') {
                outputTokens = json.usage?.output_tokens ?? outputTokens;
              } else if (json.type === 'message_stop') {
                reportUsage();
              }
              if (json.type === 'content_block_delta') {
                const text = json.delta?.text || '';
                if (text) {
                  fullText += text;
                  callbacks.onChunk(text);
                }
              }
            } catch {
              // Incomplete chunks
            }
          }
        }
      }

      reportUsage();
      callbacks.onDone(fullText);
      return; // success — exit the token loop
    } catch (error: any) {
      if (error.name === 'AbortError') {
        callbacks.onDone('');
        return;
      }
      lastError = error;
      // If this was an auth error and we have more tokens, continue to next
      if (keyIdx + 1 < tokens.length) continue;
    }
  }

  // All tokens exhausted — report the last error
  if (lastError) {
    callbacks.onError(lastError);
  }
}

export async function testAnthropicConnection(config: AIProviderConfig): Promise<{ success: boolean; message: string }> {
  try {
    if (!config.apiKey) return { success: false, message: 'API key is missing.' };
    const res = await fetch(`${config.baseUrl.replace(/\/$/, '')}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': config.apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: config.selectedModel,
        max_tokens: 5,
        messages: [{ role: 'user', content: 'hi' }]
      })
    });
    if (res.ok) {
      return { success: true, message: 'Connected to Anthropic API successfully!' };
    }
    const err = await res.json();
    return { success: false, message: err.error?.message || 'Connection failed' };
  } catch (err: any) {
    return { success: false, message: err.message || 'Connection failed' };
  }
}
