export interface FileItem {
  id: string;
  name: string;
  path: string;
  content: string;
  isFolder: boolean;
  children?: FileItem[];
  isOpen?: boolean;
  isDirty?: boolean;
  language?: string;
  handle?: any; // FileSystemFileHandle or FileSystemDirectoryHandle
}

export type EditorTheme = 
  | 'vs-dark' 
  | 'vs-light' 
  | 'hc-black' 
  | 'one-dark-pro' 
  | 'dracula' 
  | 'monokai' 
  | 'github-dark' 
  | 'github-light';

export interface EditorTab {
  fileId: string;
  filePath: string;
  fileName: string;
  language: string;
  isDirty: boolean;
}

export type ActiveSidebarTab = 'explorer' | 'search' | 'ai' | 'agent' | 'mcp' | 'templates' | 'settings';

export type BottomPanelTab = 'terminal' | 'preview' | 'output' | 'problems';

export interface TerminalHistoryItem {
  id: string;
  type: 'command' | 'output' | 'error' | 'system';
  text: string;
  timestamp: Date;
}

export interface SearchResult {
  file: FileItem;
  line: number;
  match: string;
  lineContent: string;
}

export interface IDEPreferences {
  theme: EditorTheme;
  fontSize: number;
  tabSize: number;
  wordWrap: 'on' | 'off' | 'wordWrapColumn' | 'bounded';
  minimap: boolean;
  lineNumbers: 'on' | 'off' | 'relative';
  bracketPairColorization: boolean;
  quickSuggestions: boolean;
  inlineSuggestions: boolean;
  autoSave: boolean;
  autoSaveDelay: number;
  inlineAiAutoSuggest: boolean;
  formatOnSave: boolean;
}
