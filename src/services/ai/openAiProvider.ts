import { AIProviderConfig, AIStreamCallbacks, ChatMessage } from '../../types/ai';
import { harvestUsage } from './caveman';

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

// Transient upstream failures worth retrying (OpenRouter routes flap often)
const RETRYABLE_STATUSES = new Set([408, 429, 500, 502, 503, 504, 529]);
const MAX_ATTEMPTS = 3;

function isAbort(error: any): boolean {
  return error?.name === 'AbortError';
}

function isNetworkFailure(error: any): boolean {
  return error instanceof TypeError || /failed to fetch|networkerror|load failed/i.test(error?.message || '');
}

async function readErrorMessage(response: Response): Promise<string> {
  const errorText = await response.text().catch(() => '');
  let message = `HTTP ${response.status}: ${response.statusText || 'Request failed'}`;

  try {
    const json = JSON.parse(errorText);
    message = json.error?.message || json.message || message;
    const raw = json.error?.metadata?.raw ?? json.metadata?.raw;
    if (raw) {
      message += typeof raw === 'string'
        ? ` | Provider said: ${raw}`
        : ` | Provider said: ${JSON.stringify(raw)}`;
    }
  } catch {
    if (errorText && !errorText.trim().startsWith('<')) {
      message += ` | ${errorText.slice(0, 300)}`;
    }
  }
  return message;
}

function humanizeError(error: any): Error {
  if (isNetworkFailure(error)) {
    return new Error(
      'Could not reach the AI endpoint (network/CORS blocked or offline). ' +
      'If this provider blocks browser CORS, route it through the dev proxy.'
    );
  }
  return error instanceof Error ? error : new Error(String(error));
}

export async function streamOpenAiCompatible(
  config: AIProviderConfig,
  messages: ChatMessage[],
  systemPrompt: string,
  callbacks: AIStreamCallbacks,
  signal?: AbortSignal
): Promise<void> {
  const endpoint = `${config.baseUrl.replace(/\/$/, '')}/chat/completions`;

  // Build token list for multi-key fallback
  const tokens: string[] = config.apiTokens?.length
    ? config.apiTokens
    : (config.apiKey ? [config.apiKey] : []);
  let tokenIdx = 0;

  function buildHeaders(key: string): Record<string, string> {
    const h: Record<string, string> = { 'Content-Type': 'application/json' };
    if (key) h['Authorization'] = `Bearer ${key}`;
    if (config.id === 'openrouter') {
      h['HTTP-Referer'] = window.location.origin;
      h['X-Title'] = 'ZeyAD IDE';
    }
    return h;
  }

  let headers = buildHeaders(tokens[0] || '');

  const formattedMessages = [
    { role: 'system', content: systemPrompt },
    ...messages.map(m => {
      const images = (m.attachments || []).filter(a => a.mimeType !== 'image/svg+xml');
      if (m.role === 'user' && images.length > 0) {
        return {
          role: m.role,
          content: [
            ...images.map(a => ({ type: 'image_url', image_url: { url: a.dataUrl } })),
            ...(m.content ? [{ type: 'text', text: m.content }] : [])
          ]
        };
      }
      return { role: m.role, content: m.content };
    })
  ];

  // Ask for usage stats where supported (strict servers reject the extra field)
  const USAGE_REQUEST_PROVIDERS = new Set(['openai', 'deepseek', 'groq', 'openrouter', 'felo']);

  const body = JSON.stringify({
    model: config.selectedModel,
    messages: formattedMessages,
    stream: true,
    temperature: 0.3,
    ...(USAGE_REQUEST_PROVIDERS.has(config.id) ? { stream_options: { include_usage: true } } : {})
  });

  // Once any token reached the UI we can no longer safely retry (would duplicate output)
  let contentStarted = false;
  const guardedCallbacks: AIStreamCallbacks = {
    ...callbacks,
    onChunk: (chunk) => {
      contentStarted = true;
      callbacks.onChunk(chunk);
    }
  };

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const response = await fetch(endpoint, { method: 'POST', headers, signal, body });

      if (!response.ok) {
        const message = await readErrorMessage(response);

        // Auth / rate-limit errors: try next token if available (multi-key fallback)
        const isAuthError = response.status === 401 || response.status === 403;
        const isRetryable = RETRYABLE_STATUSES.has(response.status);
        if (!contentStarted && (isAuthError || isRetryable) && tokenIdx + 1 < tokens.length) {
          tokenIdx++;
          headers = buildHeaders(tokens[tokenIdx]);
          // No sleep on first token switch — go immediately
          if (tokenIdx > 1) await sleep(150);
          continue; // retry with next token
        }

        // Retry transient upstream/provider errors (e.g. OpenRouter "Provider returned error")
        if (!contentStarted && attempt < MAX_ATTEMPTS && isRetryable) {
          await sleep(300 * attempt); // was 600ms, halved
          continue;
        }

        if (isRetryable) {
          throw new Error(`${message} (retried ${MAX_ATTEMPTS - 1}x — the model route seems down; try another model/provider)`);
        }
        throw new Error(message);
      }

      if (!response.body) {
        throw new Error('ReadableStream not supported on response body.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let fullText = '';
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith(':')) continue;
          if (trimmed === 'data: [DONE]') continue;

          if (trimmed.startsWith('data: ')) {
            try {
              const json = JSON.parse(trimmed.slice(6));
              if (json.error) {
                const raw = json.error.metadata?.raw;
                throw new Error(
                  `${json.error.message || 'Stream error'}` +
                  (typeof raw === 'string' ? ` | Provider said: ${raw}` : '')
                );
              }
              // Caveman: usage rides on the final chunk (OpenRouter) or a trailing
              // choices-less chunk (OpenAI stream_options.include_usage)
              if (json.usage) {
                harvestUsage(guardedCallbacks, {
                  inputTokens: json.usage.prompt_tokens,
                  outputTokens: json.usage.completion_tokens,
                  totalTokens: json.usage.total_tokens,
                }, `${config.id}/sse`);
              }
              const delta = json.choices?.[0]?.delta?.content || '';
              if (delta) {
                fullText += delta;
                guardedCallbacks.onChunk(delta);
              }
            } catch (parseErr: any) {
              if (parseErr instanceof Error && !(parseErr instanceof SyntaxError)) {
                throw parseErr;
              }
              // Ignore parse errors on incomplete chunks
            }
          }
        }
      }

      guardedCallbacks.onDone(fullText);
      return;
    } catch (error: any) {
      if (isAbort(error)) {
        callbacks.onDone('');
        return;
      }
      if (!contentStarted && attempt < MAX_ATTEMPTS && isNetworkFailure(error)) {
        await sleep(600 * attempt);
        continue;
      }
      callbacks.onError(humanizeError(error));
      return;
    }
  }
}

export async function testOpenAiConnection(config: AIProviderConfig): Promise<{ success: boolean; message: string }> {
  try {
    const endpoint = `${config.baseUrl.replace(/\/$/, '')}/models`;
    const headers: Record<string, string> = {};
    if (config.apiKey) headers['Authorization'] = `Bearer ${config.apiKey}`;

    const res = await fetch(endpoint, { method: 'GET', headers });
    if (res.ok) {
      return { success: true, message: 'Connected successfully!' };
    }
    return { success: false, message: `Status ${res.status}: ${res.statusText}` };
  } catch (err: any) {
    return { success: false, message: err.message || 'Connection failed' };
  }
}
