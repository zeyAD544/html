export type AIProviderId = 
  | 'openai' 
  | 'gemini' 
  | 'anthropic' 
  | 'deepseek' 
  | 'groq' 
  | 'ollama' 
  | 'openrouter' 
  | 'felo'
  | 'custom';

export interface AIModelOption {
  id: string;
  name: string;
  provider: AIProviderId;
  description?: string;
  contextWindow?: number;
  recommended?: boolean;
}

export interface AIProviderConfig {
  id: AIProviderId;
  name: string;
  apiKey: string;
  /** Ordered list of tokens for automatic fallback. First = primary. */
  apiTokens?: string[];
  baseUrl: string;
  enabled: boolean;
  selectedModel: string;
  customModels: string[];
  defaultBaseUrl: string;
}

export interface TokenUsage {
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  source: string;
}

export interface ChatAttachment {
  id: string;
  name: string;
  mimeType: string;
  dataUrl: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: Date;
  provider?: AIProviderId;
  model?: string;
  contextFiles?: string[];
  isStreaming?: boolean;
  error?: string;
  usage?: TokenUsage;
  attachments?: ChatAttachment[];
}

export interface AIStreamCallbacks {
  onChunk: (chunk: string) => void;
  onDone: (fullText: string) => void;
  onError: (error: Error) => void;
  onUsage?: (usage: TokenUsage) => void;
}

export interface CodeCompletionContext {
  codeBefore: string;
  codeAfter: string;
  language: string;
  filePath: string;
  projectContext?: string;
}

export interface InlinePromptRequest {
  instruction: string;
  selectedCode?: string;
  fullFileContent: string;
  filePath: string;
  language: string;
}
