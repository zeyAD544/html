import React from 'react';
import { 
  FileCode2, 
  FileJson, 
  FileText, 
  FileType2, 
  Folder, 
  FolderOpen, 
  File, 
  FileTerminal,
  Database,
  Globe,
  Settings,
  Image,
  Flame,
  Binary,
  Layers,
  Cpu,
  Gamepad2
} from 'lucide-react';

interface FileIconProps {
  filename: string;
  isFolder?: boolean;
  isOpen?: boolean;
  className?: string;
}

export const FileIcon: React.FC<FileIconProps> = ({ 
  filename, 
  isFolder = false, 
  isOpen = false, 
  className = "w-4 h-4" 
}) => {
  if (isFolder) {
    return isOpen ? (
      <FolderOpen className={`${className} text-flare`} />
    ) : (
      <Folder className={`${className} text-flare`} />
    );
  }

  const name = filename.toLowerCase();
  const ext = name.split('.').pop() || '';

  // Specific filename matches
  if (name === 'package.json') return <FileJson className={`${className} text-aurora`} />;
  if (name.includes('vite.config') || name.includes('webpack.config')) return <Flame className={`${className} text-spectrum`} />;
  if (name.includes('tsconfig') || name.includes('jsconfig')) return <FileCode2 className={`${className} text-beam`} />;
  if (name.startsWith('.env')) return <Settings className={`${className} text-flare`} />;
  if (name === 'dockerfile') return <Layers className={`${className} text-ion`} />;
  if (name === 'readme.md') return <FileText className={`${className} text-beam`} />;

  // Extension matches
  switch (ext) {
    case 'ts':
    case 'tsx':
      return <FileCode2 className={`${className} text-beam`} />;
    case 'js':
    case 'jsx':
    case 'mjs':
      return <FileCode2 className={`${className} text-flare`} />;
    case 'html':
    case 'htm':
      return <Globe className={`${className} text-orange-500`} />;
    case 'css':
    case 'scss':
    case 'less':
      return <FileType2 className={`${className} text-sky-400`} />;
    case 'json':
      return <FileJson className={`${className} text-flare`} />;
    case 'py':
    case 'pyw':
      return <Cpu className={`${className} text-aurora`} />;
    case 'rs':
      return <Flame className={`${className} text-orange-600`} />;
    case 'go':
      return <Binary className={`${className} text-ion`} />;
    case 'c':
    case 'cpp':
    case 'h':
    case 'hpp':
      return <FileCode2 className={`${className} text-indigo-400`} />;
    case 'java':
    case 'kt':
    case 'kts':
      return <FileCode2 className={`${className} text-rose-500`} />;
    case 'php':
      return <FileCode2 className={`${className} text-indigo-300`} />;
    case 'luau':
    case 'lua':
    case 'rbxm':
    case 'rbxmx':
      return <Gamepad2 className={`${className} text-ember`} />;
    case 'sql':
      return <Database className={`${className} text-teal-400`} />;
    case 'sh':
    case 'bash':
    case 'zsh':
    case 'ps1':
    case 'bat':
      return <FileTerminal className={`${className} text-green-400`} />;
    case 'md':
    case 'markdown':
    case 'txt':
      return <FileText className={`${className} text-slate-300`} />;
    case 'png':
    case 'jpg':
    case 'jpeg':
    case 'gif':
    case 'svg':
    case 'webp':
      return <Image className={`${className} text-spectrum`} />;
    default:
      return <File className={`${className} text-moon`} />;
  }
};
