import { 
  AIModelOption, 
  AIProviderConfig, 
  AIProviderId, 
  AIStreamCallbacks, 
  ChatMessage, 
  InlinePromptRequest 
} from '../../types/ai';
import { streamOpenAiCompatible, testOpenAiConnection } from './openAiProvider';
import { streamGemini, testGeminiConnection } from './geminiProvider';
import { streamAnthropic, testAnthropicConnection } from './anthropicProvider';
import { streamOllama, testOllamaConnection } from './ollamaProvider';
import { humanizeProviderError } from './providerErrors';

export const AVAILABLE_MODELS: AIModelOption[] = [
  // OpenAI
  { id: 'gpt-4o', name: 'GPT-4o (Omni)', provider: 'openai', description: 'Fast, intelligent flagship model', recommended: true },
  { id: 'gpt-4o-mini', name: 'GPT-4o Mini', provider: 'openai', description: 'Affordable and rapid' },
  { id: 'o1', name: 'o1 Reasoning', provider: 'openai', description: 'Deep reasoning and complex coding' },
  { id: 'o3-mini', name: 'o3-mini', provider: 'openai', description: 'Fast frontier reasoning' },
  
  // Google Gemini
  { id: 'gemini-2.0-flash', name: 'Gemini 2.0 Flash', provider: 'gemini', description: 'Next-gen speed & coding ability', recommended: true },
  { id: 'gemini-1.5-pro', name: 'Gemini 1.5 Pro', provider: 'gemini', description: '2M token context window' },
  { id: 'gemini-1.5-flash', name: 'Gemini 1.5 Flash', provider: 'gemini', description: 'Ultra-fast multimodal' },
  
  // Anthropic Claude
  { id: 'claude-3-7-sonnet-20250219', name: 'Claude 3.7 Sonnet', provider: 'anthropic', description: 'Hybrid reasoning and top coding', recommended: true },
  { id: 'claude-3-5-sonnet-20241022', name: 'Claude 3.5 Sonnet', provider: 'anthropic', description: 'Industry standard for code' },
  { id: 'claude-3-5-haiku-20241022', name: 'Claude 3.5 Haiku', provider: 'anthropic', description: 'Lightning fast' },
  
  // DeepSeek
  { id: 'deepseek-chat', name: 'DeepSeek V3', provider: 'deepseek', description: 'Powerful open architecture code model', recommended: true },
  { id: 'deepseek-reasoner', name: 'DeepSeek R1', provider: 'deepseek', description: 'Open reasoning frontier model' },
  
  // Groq
  { id: 'llama-3.3-70b-versatile', name: 'Llama 3.3 70B (Groq)', provider: 'groq', description: 'Sub-second inference speed', recommended: true },
  { id: 'mixtral-8x7b-32768', name: 'Mixtral 8x7B (Groq)', provider: 'groq', description: 'High throughput MoE' },
  
  // Ollama Local
  { id: 'llama3', name: 'Llama 3 (Local)', provider: 'ollama', description: 'Meta Llama 3 on localhost' },
  { id: 'qwen2.5-coder', name: 'Qwen 2.5 Coder (Local)', provider: 'ollama', description: 'Top tier open coding model' },
  { id: 'deepseek-coder', name: 'DeepSeek Coder (Local)', provider: 'ollama', description: 'Code-specialized local LLM' },
  
  // OpenRouter
  { id: 'stealth/ox-alpha', name: 'Stealth Ox Alpha (OpenRouter)', provider: 'openrouter', description: 'Stealth AI model via OpenRouter', recommended: true },
  { id: 'anthropic/claude-sonnet-4', name: 'Claude Sonnet 4 (OpenRouter)', provider: 'openrouter', description: 'Via OpenRouter API' },
  { id: 'anthropic/claude-3.5-sonnet', name: 'Claude 3.5 Sonnet (OpenRouter)', provider: 'openrouter', description: 'Via OpenRouter API' },
  { id: 'openai/gpt-4o', name: 'GPT-4o (OpenRouter)', provider: 'openrouter', description: 'Via OpenRouter API' },
  { id: 'google/gemini-2.5-flash-preview', name: 'Gemini 2.5 Flash (OpenRouter)', provider: 'openrouter', description: 'Via OpenRouter API' },
  { id: 'deepseek/deepseek-r1', name: 'DeepSeek R1 (OpenRouter)', provider: 'openrouter', description: 'Via OpenRouter API' },

  // Felo API Platform
  { id: 'ox-alpha', name: 'OX Alpha (Felo)', provider: 'felo', description: 'Stealth frontier reasoning, 1M context', recommended: true },

  // Custom
  { id: 'default', name: 'Custom Model', provider: 'custom', description: 'OpenAI-compatible server' }
];

export const AiService = {
  getDefaultSystemPrompt(activeFileName?: string, fileStructure?: string, mcpPrompt?: string): string {
    return `You are an expert AI Software Engineer and Pair Programmer integrated directly into ZeyAD IDE.
You write clean, performant, modern, maintainable, and bug-free code.

Context:
${activeFileName ? `- Current Active File: ${activeFileName}` : ''}
${fileStructure ? `- Project Workspace Structure:\n${fileStructure}` : ''}
${mcpPrompt || ''}

Guidelines:
1. Always format code snippets using markdown code blocks with correct language identifiers (e.g. \`\`\`typescript, \`\`\`luau, \`\`\`python, \`\`\`html).
2. When answering user questions, provide concise, clear explanations alongside the exact code solutions.
3. Be ready to generate full files, refactor existing code, fix syntax/logic errors, and write unit tests.
4. When writing Luau or Roblox code, follow modern Luau strict typing standards (e.g. \`--!strict\`, \`task.wait()\`, \`game:GetService()\`, proper type annotations).`;
  },

  async streamChat(
    providerId: AIProviderId,
    providers: Record<AIProviderId, AIProviderConfig>,
    messages: ChatMessage[],
    activeFileName?: string,
    fileStructure?: string,
    mcpPrompt?: string,
    callbacks: AIStreamCallbacks = { onChunk: () => {}, onDone: () => {}, onError: () => {} },
    signal?: AbortSignal
  ): Promise<void> {
    const config = providers[providerId];
    if (!config) {
      callbacks.onError(new Error(`Provider ${providerId} not found.`));
      return;
    }

    const systemPrompt = this.getDefaultSystemPrompt(activeFileName, fileStructure, mcpPrompt);
    return this.streamWithSystemPrompt(providerId, config, messages, systemPrompt, callbacks, signal);
  },

  // Low-level dispatch used by chat AND the autonomous agent (custom system prompt).
  async streamWithSystemPrompt(
    providerId: AIProviderId,
    config: AIProviderConfig | undefined,
    messages: ChatMessage[],
    systemPrompt: string,
    callbacks: AIStreamCallbacks,
    signal?: AbortSignal
  ): Promise<void> {
    if (!config) {
      throw new Error(`Provider ${providerId} not configured.`);
    }

    const hadImages = messages.some(m => (m.attachments?.length || 0) > 0);
    const wrappedCallbacks: AIStreamCallbacks = {
      ...callbacks,
      onError: (err) => callbacks.onError(humanizeProviderError(err, { hadImages, modelName: config.selectedModel }))
    };

    try {
      switch (providerId) {
        case 'gemini':
          return await streamGemini(config, messages, systemPrompt, wrappedCallbacks, signal);
        case 'anthropic':
          return await streamAnthropic(config, messages, systemPrompt, wrappedCallbacks, signal);
        case 'ollama':
          return await streamOllama(config, messages, systemPrompt, wrappedCallbacks, signal);
        case 'openai':
        case 'deepseek':
        case 'groq':
        case 'openrouter':
        case 'custom':
        default:
          return await streamOpenAiCompatible(config, messages, systemPrompt, wrappedCallbacks, signal);
      }
    } catch (err) {
      throw humanizeProviderError(err, { hadImages, modelName: config.selectedModel });
    }
  },

  async streamInlineEdit(
    providerId: AIProviderId,
    providers: Record<AIProviderId, AIProviderConfig>,
    request: InlinePromptRequest,
    callbacks: AIStreamCallbacks,
    signal?: AbortSignal
  ): Promise<void> {
    const config = providers[providerId];
    if (!config) {
      callbacks.onError(new Error(`Provider ${providerId} not found.`));
      return;
    }

    const systemPrompt = `You are an automated code generator inside an inline IDE refactoring tool.
Task: The user wants to modify or generate code based on their instruction.
CRITICAL RULES:
1. OUTPUT RAW CODE ONLY.
2. DO NOT wrap your output in markdown code fences (\`\`\` or \`\`\`${request.language}).
3. DO NOT include any conversational text, explanations, greetings, or notes before or after the code.
4. If modifying selected code, return ONLY the replacement code for the selection.
5. If creating new code, return the exact code to insert.`;

    let userPrompt = `File: ${request.filePath} (Language: ${request.language})\n`;
    if (request.selectedCode) {
      userPrompt += `Target Selected Code:\n${request.selectedCode}\n\n`;
    }
    userPrompt += `Instruction: ${request.instruction}\n\nFull File Context for reference:\n${request.fullFileContent}`;

    const messages: ChatMessage[] = [
      {
        id: 'inline-prompt',
        role: 'user',
        content: userPrompt,
        timestamp: new Date()
      }
    ];

    let buffer = '';
    const cleanCallbacks: AIStreamCallbacks = {
      onChunk: (chunk) => {
        buffer += chunk;
        // Strip code fence if the model accidentally included one
        let cleaned = buffer;
        if (cleaned.startsWith('```')) {
          cleaned = cleaned.replace(/^```[a-zA-Z0-9_-]*\n?/, '').replace(/```$/, '');
        }
        callbacks.onChunk(cleaned);
      },
      onDone: (text) => {
        let cleaned = text.trim();
        if (cleaned.startsWith('```')) {
          cleaned = cleaned.replace(/^```[a-zA-Z0-9_-]*\n?/, '').replace(/\n?```$/, '');
        }
        callbacks.onDone(cleaned);
      },
      onError: callbacks.onError
    };

    switch (providerId) {
      case 'gemini':
        return streamGemini(config, messages, systemPrompt, cleanCallbacks, signal);
      case 'anthropic':
        return streamAnthropic(config, messages, systemPrompt, cleanCallbacks, signal);
      case 'ollama':
        return streamOllama(config, messages, systemPrompt, cleanCallbacks, signal);
      default:
        return streamOpenAiCompatible(config, messages, systemPrompt, cleanCallbacks, signal);
    }
  },

  async testConnection(providerId: AIProviderId, config: AIProviderConfig): Promise<{ success: boolean; message: string; models?: string[] }> {
    switch (providerId) {
      case 'gemini':
        return testGeminiConnection(config);
      case 'anthropic':
        return testAnthropicConnection(config);
      case 'ollama':
        return testOllamaConnection(config);
      default:
        return testOpenAiConnection(config);
    }
  }
};
