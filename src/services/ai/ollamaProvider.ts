import { AIProviderConfig, AIStreamCallbacks, ChatMessage } from '../../types/ai';
import { harvestUsage } from './caveman';
import { stripDataUrlPrefix } from '../media/mediaService';

export async function streamOllama(
  config: AIProviderConfig,
  messages: ChatMessage[],
  systemPrompt: string,
  callbacks: AIStreamCallbacks,
  signal?: AbortSignal
): Promise<void> {
  const endpoint = `${config.baseUrl.replace(/\/$/, '')}/api/chat`;

  const formattedMessages = [
    { role: 'system', content: systemPrompt },
    ...messages.map(m => {
      const images = (m.attachments || [])
        .filter(a => a.mimeType === 'image/jpeg' || a.mimeType === 'image/png')
        .map(a => stripDataUrlPrefix(a.dataUrl));
      if (images.length > 0) {
        return { role: m.role, content: m.content, images };
      }
      return { role: m.role, content: m.content };
    })
  ];

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      signal,
      body: JSON.stringify({
        model: config.selectedModel || 'llama3',
        messages: formattedMessages,
        stream: true,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Ollama Error ${response.status}: ${errorText || response.statusText}`);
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
        if (!trimmed) continue;

        try {
          const json = JSON.parse(trimmed);
          // Caveman: the final `done:true` line carries local token counts
          if (json.done) {
            harvestUsage(callbacks, {
              inputTokens: json.prompt_eval_count,
              outputTokens: json.eval_count,
            }, 'ollama/ndjson');
            continue;
          }
          const chunk = json.message?.content || '';
          if (chunk) {
            fullText += chunk;
            callbacks.onChunk(chunk);
          }
        } catch {
          // Incomplete JSON
        }
      }
    }

    callbacks.onDone(fullText);
  } catch (error: any) {
    if (error.name === 'AbortError') {
      callbacks.onDone('');
      return;
    }
    callbacks.onError(error);
  }
}

export async function testOllamaConnection(config: AIProviderConfig): Promise<{ success: boolean; message: string; models?: string[] }> {
  try {
    const endpoint = `${config.baseUrl.replace(/\/$/, '')}/api/tags`;
    const res = await fetch(endpoint);
    if (res.ok) {
      const data = await res.json();
      const models = data.models?.map((m: any) => m.name) || [];
      return { 
        success: true, 
        message: `Connected to Ollama! Found ${models.length} local models.`,
        models
      };
    }
    return { success: false, message: `Status ${res.status}: ${res.statusText}` };
  } catch (err: any) {
    return { success: false, message: `Cannot connect to Ollama at ${config.baseUrl}. Make sure Ollama is running (ollama serve) and CORS is allowed.` };
  }
}
