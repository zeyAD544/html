import { AIProviderConfig, AIProviderId } from '../types/ai';
import { EditorTab, FileItem, IDEPreferences } from '../types/ide';
import { DEFAULT_WEB_PROJECT } from './fileSystem/defaultProjects';

const PREFS_KEY = 'nova_ide_preferences';

/** True when the stored workspace is still the untouched default seed. */
function isUntouchedDefault(files: FileItem[]): boolean {
  const flatten = (list: FileItem[]): FileItem[] =>
    list.flatMap(f => (f.isFolder ? flatten(f.children || []) : [f]));
  const stored = flatten(files).sort((a, b) => a.path.localeCompare(b.path));
  const seed = flatten(DEFAULT_WEB_PROJECT).sort((a, b) => a.path.localeCompare(b.path));
  if (stored.length !== seed.length) return false;
  return seed.every((d, i) => stored[i].path === d.path && stored[i].content === d.content);
}
const PROVIDERS_KEY = 'nova_ide_providers';
const FILES_KEY = 'nova_ide_workspace_files';
const TABS_KEY = 'nova_ide_open_tabs';
const ACTIVE_TAB_KEY = 'nova_ide_active_tab';

export const DEFAULT_PREFERENCES: IDEPreferences = {
  theme: 'vs-dark',
  fontSize: 14,
  tabSize: 2,
  wordWrap: 'on',
  minimap: true,
  lineNumbers: 'on',
  bracketPairColorization: true,
  quickSuggestions: true,
  inlineSuggestions: true,
  autoSave: true,
  autoSaveDelay: 1000,
  inlineAiAutoSuggest: false,
  formatOnSave: true
};

export const DEFAULT_PROVIDERS: Record<AIProviderId, AIProviderConfig> = {
  openai: {
    id: 'openai',
    name: 'OpenAI',
    apiKey: '',
    baseUrl: 'https://api.openai.com/v1',
    enabled: true,
    selectedModel: 'gpt-4o',
    customModels: ['gpt-4o', 'gpt-4o-mini', 'o1', 'o3-mini'],
    defaultBaseUrl: 'https://api.openai.com/v1'
  },
  gemini: {
    id: 'gemini',
    name: 'Google Gemini',
    apiKey: '',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    enabled: true,
    selectedModel: 'gemini-2.0-flash',
    customModels: ['gemini-2.0-flash', 'gemini-1.5-pro', 'gemini-1.5-flash'],
    defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta'
  },
  anthropic: {
    id: 'anthropic',
    name: 'Anthropic Claude',
    apiKey: '',
    baseUrl: 'https://api.anthropic.com/v1',
    enabled: false,
    selectedModel: 'claude-3-7-sonnet-20250219',
    customModels: ['claude-3-7-sonnet-20250219', 'claude-3-5-sonnet-20241022', 'claude-3-5-haiku-20241022'],
    defaultBaseUrl: 'https://api.anthropic.com/v1'
  },
  deepseek: {
    id: 'deepseek',
    name: 'DeepSeek',
    apiKey: '',
    baseUrl: 'https://api.deepseek.com/v1',
    enabled: false,
    selectedModel: 'deepseek-chat',
    customModels: ['deepseek-chat', 'deepseek-reasoner'],
    defaultBaseUrl: 'https://api.deepseek.com/v1'
  },
  groq: {
    id: 'groq',
    name: 'Groq (Ultra-Fast)',
    apiKey: '',
    baseUrl: 'https://api.groq.com/openai/v1',
    enabled: false,
    selectedModel: 'llama-3.3-70b-versatile',
    customModels: ['llama-3.3-70b-versatile', 'mixtral-8x7b-32768', 'gemma2-9b-it'],
    defaultBaseUrl: 'https://api.groq.com/openai/v1'
  },
  ollama: {
    id: 'ollama',
    name: 'Ollama (Local LLM)',
    apiKey: '',
    baseUrl: 'http://localhost:11434',
    enabled: false,
    selectedModel: 'llama3',
    customModels: ['llama3', 'mistral', 'codellama', 'qwen2.5-coder', 'deepseek-coder'],
    defaultBaseUrl: 'http://localhost:11434'
  },
  openrouter: {
    id: 'openrouter',
    name: 'OpenRouter',
    apiKey: '',
    baseUrl: 'https://openrouter.ai/api/v1',
    enabled: false,
    selectedModel: 'anthropic/claude-3.5-sonnet',
    customModels: ['anthropic/claude-3.5-sonnet', 'openai/gpt-4o', 'deepseek/deepseek-r1'],
    defaultBaseUrl: 'https://openrouter.ai/api/v1'
  },
  felo: {
    id: 'felo',
    name: 'Felo API (OX Alpha)',
    apiKey: '',
    baseUrl: '/felo/api/v1',
    enabled: true,
    selectedModel: 'ox-alpha',
    customModels: ['ox-alpha'],
    defaultBaseUrl: '/felo/api/v1'
  },
  custom: {
    id: 'custom',
    name: 'Custom (OpenAI Compatible)',
    apiKey: '',
    baseUrl: 'http://localhost:8000/v1',
    enabled: false,
    selectedModel: 'default',
    customModels: ['default'],
    defaultBaseUrl: 'http://localhost:8000/v1'
  }
};

export const StorageService = {
  getPreferences(): IDEPreferences {
    try {
      const data = localStorage.getItem(PREFS_KEY);
      return data ? { ...DEFAULT_PREFERENCES, ...JSON.parse(data) } : DEFAULT_PREFERENCES;
    } catch {
      return DEFAULT_PREFERENCES;
    }
  },

  savePreferences(prefs: IDEPreferences): void {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch (e) {
      console.error('Failed to save preferences', e);
    }
  },

  getProviders(): Record<AIProviderId, AIProviderConfig> {
    try {
      const data = localStorage.getItem(PROVIDERS_KEY);
      if (!data) return DEFAULT_PROVIDERS;
      const parsed = JSON.parse(data);
      // Migrate Felo to the dev-proxy base URL (direct calls are CORS-blocked by the API)
      if (parsed.felo && parsed.felo.baseUrl === 'https://openapi.felo.ai/api/v1') {
        parsed.felo.baseUrl = DEFAULT_PROVIDERS.felo.baseUrl;
      }
      // Merge with defaults to ensure any new provider or model is present
      const result = { ...DEFAULT_PROVIDERS };
      for (const key of Object.keys(DEFAULT_PROVIDERS) as AIProviderId[]) {
        if (parsed[key]) {
          result[key] = { ...DEFAULT_PROVIDERS[key], ...parsed[key] };
        }
      }
      return result;
    } catch {
      return DEFAULT_PROVIDERS;
    }
  },

  saveProviders(providers: Record<AIProviderId, AIProviderConfig>): void {
    try {
      localStorage.setItem(PROVIDERS_KEY, JSON.stringify(providers));
    } catch (e) {
      console.error('Failed to save providers', e);
    }
  },

  getFiles(): FileItem[] {
    try {
      const data = localStorage.getItem(FILES_KEY);
      if (!data) return [];
      const files = JSON.parse(data) as FileItem[];
      // One-time cleanup: if the workspace is still the untouched default
      // seed (same files, byte-identical content), clear it — users start
      // with an empty workspace and upload or build their own project.
      if (isUntouchedDefault(files)) {
        localStorage.removeItem(FILES_KEY);
        return [];
      }
      return files;
    } catch {
      return [];
    }
  },

  saveFiles(files: FileItem[]): void {
    try {
      // Don't save circular or native handles to localStorage
      const cleanFiles = (list: FileItem[]): FileItem[] => {
        return list.map(item => ({
          id: item.id,
          name: item.name,
          path: item.path,
          content: item.content,
          isFolder: item.isFolder,
          language: item.language,
          isOpen: item.isOpen,
          children: item.children ? cleanFiles(item.children) : undefined
        }));
      };
      localStorage.setItem(FILES_KEY, JSON.stringify(cleanFiles(files)));
    } catch (e) {
      console.error('Failed to save files', e);
    }
  },

  getOpenTabs(): EditorTab[] {
    try {
      const data = localStorage.getItem(TABS_KEY);
      return data ? JSON.parse(data) : [
        {
          fileId: 'f-index-html',
          filePath: 'index.html',
          fileName: 'index.html',
          language: 'html',
          isDirty: false
        }
      ];
    } catch {
      return [];
    }
  },

  saveOpenTabs(tabs: EditorTab[]): void {
    try {
      localStorage.setItem(TABS_KEY, JSON.stringify(tabs));
    } catch (e) {
      console.error('Failed to save tabs', e);
    }
  },

  getActiveTabId(): string | null {
    return localStorage.getItem(ACTIVE_TAB_KEY) || 'f-index-html';
  },

  saveActiveTabId(fileId: string | null): void {
    if (fileId) {
      localStorage.setItem(ACTIVE_TAB_KEY, fileId);
    } else {
      localStorage.removeItem(ACTIVE_TAB_KEY);
    }
  }
};
