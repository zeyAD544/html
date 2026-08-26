import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Send,
  CircleStop,
  CircleCheck,
  CircleX,
  LoaderCircle,
  FilePlus,
  FilePen,
  Trash2,
  ExternalLink,
  Zap,
  Camera,
  Paperclip,
  X,
  AlertCircle,
  HelpCircle,
  CheckCircle2,
  Wrench,
  ChevronDown,
  ChevronUp,
  ListChecks,
  RotateCcw,
  Eye,
  ChevronDown as ChevronDownIcon,
  Monitor,
  History as HistoryIcon,
  Plus,
  Lock,
  MessageSquare,
  Sparkles,
  FolderOpen,
  Folder,
  File as FileIcon,
  Save,
  X as CloseIcon,
  Upload,
} from 'lucide-react';
import { AIProviderConfig, AIProviderId, ChatAttachment } from '../../types/ai';
import { FileItem } from '../../types/ide';
import {
  AgentMessage,
  AgentPhase,
  AgentPlan,
  AgentQuestion,
  AgentStep,
  AgentStepAction,
  AgentStepStatus,
  FileSnapshot,
} from '../../types/agent';
import { AgentService } from '../../services/ai/agentService';
import { AVAILABLE_MODELS } from '../../services/ai/aiService';
import { usePlatform } from '../../context/PlatformContext';
import { FsService } from '../../services/fileSystem/fsService';
import { McpService } from '../../services/mcp/mcpService';
import { MCPServerConfig } from '../../types/mcp';
import { PanelMast } from '../layout/PanelMast';
import {
  accumulateUsage,
  createUsageAccumulator,
  formatTokenCount,
  UsageAccumulator,
} from '../../services/ai/caveman';
import { attachmentsFromFiles, captureScreenAttachment } from '../../services/media/mediaService';
import { modelLikelyTextOnly } from '../../services/ai/providerErrors';
import { ModelSwitcher } from '../navigation/ModelSwitcher';
import { FadeHeading } from '../ui/FadeHeading';
import { GlowButton } from '../ui/GlowButton';
import { FirebaseHistoryService, HistorySession } from '../../services/firebaseHistoryService';
import { useAuth } from '../../context/AuthContext';
import { agentModelAllowed } from '../../services/ai/modelAccess';
import { FreeModelService } from '../../services/ai/freeModelService';


interface AgentSessionData {
  messages: AgentMessage[];
  steps: AgentStep[];
}

interface AgentPanelProps {
  files: FileItem[];
  activeFile: FileItem | null;
  providers: Record<AIProviderId, AIProviderConfig>;
  selectedProvider: AIProviderId;
  onSelectProvider: (providerId: AIProviderId) => void;
  onSelectModel: (providerId: AIProviderId, model: string) => void;
  onOpenSettings: () => void;
  onWriteFile: (path: string, content: string) => FileItem | null;
  onDeleteFilePath: (path: string) => void;
  onSelectFile: (file: FileItem) => void;
  mcpServers?: MCPServerConfig[];
  /** Cave Man mode: minimize token consumption. */
  caveman?: boolean;
  /** Session to load from the History tab (nonce changes trigger loads). */
  reopenSession?: { session: HistorySession<AgentSessionData>; nonce: number } | null;
  /** Navigate to the Normal Chat tab (offered on the VIP lock screen). */
  onOpenChat?: () => void;
  /** Clear all workspace files (delete project). */
  onClearProject?: () => void;
}

// ─── helpers ─────────────────────────────────────────────────────────────────

function findFileByPath(files: FileItem[], path: string): FileItem | null {
  for (const f of files) {
    if (!f.isFolder && f.path === path) return f;
    if (f.isFolder && f.children) {
      const found = findFileByPath(f.children, path);
      if (found) return found;
    }
  }
  return null;
}

const ACTION_ICON: Record<AgentStepAction, React.ElementType> = {
  create: FilePlus,
  update: FilePen,
  delete: Trash2,
};
const ACTION_LABEL: Record<AgentStepAction, string> = {
  create: 'CREATE',
  update: 'EDIT',
  delete: 'DELETE',
};
const ACTION_COLOR: Record<AgentStepAction, string> = {
  create: 'text-aurora',
  update: 'text-flare',
  delete: 'text-ember',
};
const STATUS_ICON: Record<AgentStepStatus, React.ElementType> = {
  pending:    LoaderCircle,
  generating: LoaderCircle,
  applied:    CircleCheck,
  error:      CircleX,
  skipped:    CircleX,
};

const agentUid = () => Math.random().toString(36).slice(2, 10);

// ─── Project folder tree (browse & open workspace files) ─────────────────────

function sortEntries(list: FileItem[]): FileItem[] {
  return [...list].sort((a, b) => {
    if (a.isFolder !== b.isFolder) return a.isFolder ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

function TreeRow({
  item, depth, openIds, toggleFolder, onOpenFile, onDeleteFile,
}: {
  item: FileItem;
  depth: number;
  openIds: Set<string>;
  toggleFolder: (id: string) => void;
  onOpenFile: (f: FileItem) => void;
  onDeleteFile: (f: FileItem) => void;
}) {
  if (item.isFolder) {
    const open = openIds.has(item.id);
    return (
      <div>
        <div
          className="w-full flex items-center gap-1.5 px-2 py-1 rounded-lg hover:bg-white/5 text-moon hover:text-ink transition-colors group"
          style={{ paddingLeft: 8 + depth * 14 }}
        >
          <button
            onClick={() => toggleFolder(item.id)}
            className="flex-1 min-w-0 flex items-center gap-1.5 text-left"
          >
            {open ? <FolderOpen className="w-3.5 h-3.5 text-ion shrink-0" /> : <Folder className="w-3.5 h-3.5 text-faint shrink-0" />}
            <span className="text-[12px] truncate">{item.name}</span>
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); onDeleteFile(item); }}
            className="opacity-0 group-hover:opacity-100 p-0.5 rounded text-faint hover:text-ember transition-all shrink-0"
            title="Delete folder"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
        {open && item.children && sortEntries(item.children).map(child => (
          <TreeRow
            key={child.id}
            item={child}
            depth={depth + 1}
            openIds={openIds}
            toggleFolder={toggleFolder}
            onOpenFile={onOpenFile}
            onDeleteFile={onDeleteFile}
          />
        ))}
      </div>
    );
  }

  return (
    <div
      className="w-full flex items-center gap-1.5 px-2 py-1 rounded-lg hover:bg-white/5 text-moon hover:text-ink transition-colors group"
      style={{ paddingLeft: 8 + depth * 14 + 6 }}
    >
      <button
        onClick={() => onOpenFile(item)}
        className="flex-1 min-w-0 flex items-center gap-1.5 text-left"
        title={`Open ${item.path} for editing`}
      >
        <FileIcon className="w-3 h-3 text-faint shrink-0" />
        <span className="text-[12px] truncate">{item.name}</span>
      </button>
      <button
        onClick={(e) => { e.stopPropagation(); onDeleteFile(item); }}
        className="opacity-0 group-hover:opacity-100 p-0.5 rounded text-faint hover:text-ember transition-all shrink-0"
        title="Delete file"
      >
        <Trash2 className="w-3 h-3" />
      </button>
    </div>
  );
}

const UPLOAD_SKIP_RE = /(^|\/)(node_modules|\.git|dist|build|\.next|\.cache)(\/|$)/;
const BINARY_EXT_RE = /\.(png|jpe?g|gif|ico|webp|avif|woff2?|ttf|eot|otf|mp[34]|webm|wav|pdf|zip|gz|exe|dll)$/i;

function ProjectTree({
  files, onOpenFile, onUploadClick, uploading, onCreateFile, onDeleteFile, onClearProject,
}: {
  files: FileItem[];
  onOpenFile: (f: FileItem) => void;
  onUploadClick: () => void;
  uploading: boolean;
  onCreateFile: (path: string) => void;
  onDeleteFile: (f: FileItem) => void;
  onClearProject?: () => void;
}) {
  const [openIds, setOpenIds] = useState<Set<string>>(
    () => new Set(files.filter(f => f.isFolder && f.isOpen).map(f => f.id))
  );
  const [newFileName, setNewFileName] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [clearConfirm, setClearConfirm] = useState(false);

  const toggleFolder = (id: string) => setOpenIds(prev => {
    const next = new Set(prev);
    next.has(id) ? next.delete(id) : next.add(id);
    return next;
  });

  const handleCreateFile = () => {
    const name = newFileName.trim();
    if (!name) return;
    // Auto-create parent folders if path contains slashes
    onCreateFile(name);
    setNewFileName('');
    setIsCreating(false);
  };

  const handleDeleteItem = (item: FileItem) => {
    if (item.isFolder) {
      // For folders, count children and confirm
      const childCount = FsService.getAllFilesFlat(item.children || []).length;
      if (!confirm(`Delete folder "${item.name}" and its ${childCount} file${childCount !== 1 ? 's' : ''}?`)) return;
    }
    onDeleteFile(item);
  };

  const handleClearProject = () => {
    if (!clearConfirm) {
      setClearConfirm(true);
      setTimeout(() => setClearConfirm(false), 3000);
      return;
    }
    onClearProject?.();
    setClearConfirm(false);
  };

  const fileCount = FsService.getAllFilesFlat(files).length;

  return (
    <div className="w-60 shrink-0 border-r border-line bg-void/40 flex flex-col min-h-0">
      <div className="px-3 pt-3 pb-2 border-b border-line/60 space-y-2">
        {/* Header row */}
        <div className="flex items-center gap-1.5">
          <FolderOpen className="w-3.5 h-3.5 text-ion shrink-0" />
          <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-faint flex-1">
            Project · {fileCount} file{fileCount !== 1 ? 's' : ''}
          </span>
          <button
            onClick={() => setIsCreating(v => !v)}
            title="New file"
            className="interactive p-1 rounded-md text-faint hover:text-aurora hover:bg-aurora/10 transition-colors"
          >
            <FilePlus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onUploadClick}
            disabled={uploading}
            title="Upload a project folder into the workspace"
            className="interactive p-1 rounded-md text-faint hover:text-ion hover:bg-ion/10 transition-colors disabled:opacity-40"
          >
            <Upload className={uploading ? 'w-3.5 h-3.5 animate-pulse' : 'w-3.5 h-3.5'} />
          </button>
          {fileCount > 0 && onClearProject && (
            <button
              onClick={handleClearProject}
              title={clearConfirm ? 'Click again to confirm' : 'Delete all files'}
              className={`interactive p-1 rounded-md transition-colors ${
                clearConfirm
                  ? 'text-ember bg-ember/15 animate-pulse'
                  : 'text-faint hover:text-ember hover:bg-ember/10'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* New file input */}
        {isCreating && (
          <div className="flex items-center gap-1">
            <input
              autoFocus
              type="text"
              value={newFileName}
              onChange={e => setNewFileName(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') handleCreateFile();
                if (e.key === 'Escape') { setIsCreating(false); setNewFileName(''); }
              }}
              onBlur={() => { if (!newFileName.trim()) { setIsCreating(false); setNewFileName(''); } }}
              placeholder="path/to/file.ts"
              className="flex-1 px-2 py-1 rounded-md bg-white/5 border border-aurora/30 text-[11px] text-ink font-mono placeholder:text-faint/40 focus:outline-none focus:border-aurora/60"
            />
            <button
              onClick={handleCreateFile}
              disabled={!newFileName.trim()}
              className="p-1 rounded text-aurora hover:bg-aurora/10 disabled:opacity-30"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
      <div className="flex-1 overflow-y-auto panel-scroll p-2">
        {uploading ? (
          <p className="px-2 py-4 font-mono text-[10px] text-ion leading-relaxed">
            Importing folder…
          </p>
        ) : fileCount === 0 ? (
          <p className="px-2 py-4 font-mono text-[10px] text-faint leading-relaxed">
            The workspace is empty. Upload a project folder (↑), create a new file (+), or run the agent to create files.
          </p>
        ) : (
          sortEntries(files).map(item => (
            <TreeRow
              key={item.id}
              item={item}
              depth={0}
              openIds={openIds}
              toggleFolder={toggleFolder}
              onOpenFile={onOpenFile}
              onDeleteFile={handleDeleteItem}
            />
          ))
        )}
      </div>
      <p className="px-3 py-2 border-t border-line/60 font-mono text-[9px] text-faint leading-relaxed">
        Click files to edit · hover to delete
      </p>
    </div>
  );
}

// ─── File editor modal ────────────────────────────────────────────────────────

function FileEditorModal({
  path, initialContent, onSave, onClose,
}: {
  path: string;
  initialContent: string;
  onSave: (path: string, content: string) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(initialContent);
  const [savedFlash, setSavedFlash] = useState(false);
  const dirty = draft !== initialContent;

  const handleSave = () => {
    onSave(path, draft);
    setSavedFlash(true);
    setTimeout(() => setSavedFlash(false), 1800);
  };

  // Close on Escape key
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-8 bg-black/70 backdrop-blur-md"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="w-full h-full max-w-4xl titanium-card border border-white/15 rounded-2xl flex flex-col overflow-hidden">
        <div className="flex items-center gap-2 px-4 py-2.5 border-b border-line shrink-0 relative z-10">
          <FilePen className="w-3.5 h-3.5 text-flare shrink-0" />
          <span className="font-mono text-[11px] text-ink truncate flex-1">{path}</span>
          {savedFlash && (
            <span className="font-mono text-[10px] text-aurora">Saved ✓</span>
          )}
          <button
            onClick={handleSave}
            disabled={!dirty}
            className="interactive btn btn-primary px-3 py-1.5 text-xs flex items-center gap-1.5 disabled:opacity-40"
          >
            <Save className="w-3.5 h-3.5" />
            Save
          </button>
          <button
            onClick={onClose}
            aria-label="Close editor"
            className="interactive p-2 rounded-lg text-faint hover:text-white hover:bg-white/10 transition-colors z-20"
            style={{ minWidth: 32, minHeight: 32 }}
          >
            <CloseIcon className="w-5 h-5" />
          </button>
        </div>
        <textarea
          value={draft}
          onChange={e => setDraft(e.target.value)}
          spellCheck={false}
          className="flex-1 min-h-0 w-full resize-none bg-void/60 p-4 font-mono text-[12px] leading-relaxed text-moon outline-none panel-scroll"
          placeholder="File content…"
        />
        <div className="px-4 py-2 border-t border-line font-mono text-[9px] text-faint flex items-center justify-between shrink-0 relative z-10">
          <span>{draft.split('\n').length} lines · {draft.length} chars</span>
          <span>{dirty ? 'Unsaved changes' : 'Saved'}</span>
        </div>
      </div>
    </div>
  );
}

function timeAgo(ts: number): string {
  const mins = Math.floor((Date.now() - ts) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

// ─── Bubble sub-components ────────────────────────────────────────────────────

function ThinkingBubble({ label }: { label?: string }) {
  if (!label) return null;
  return (
    <div
      className="relative flex items-center gap-3 mx-2 px-4 py-3 rounded-xl overflow-hidden"
      style={{
        background: 'linear-gradient(135deg, rgba(239,35,60,0.06) 0%, rgba(239,35,60,0.02) 100%)',
        border: '1px solid rgba(239,35,60,0.12)',
        animation: 'thinkingFadeIn 0.4s cubic-bezier(0.2, 0.8, 0.2, 1)',
      }}
    >
      {/* Animated left accent bar */}
      <div
        className="absolute left-0 top-0 bottom-0 w-[2px]"
        style={{
          background: 'linear-gradient(180deg, transparent 0%, #ef233c 50%, transparent 100%)',
          animation: 'thinkingPulse 2s ease-in-out infinite',
        }}
      />
      {/* Spinning brain icon */}
      <div className="relative shrink-0">
        <LoaderCircle className="w-4 h-4 text-ember animate-spin" />
        <div className="absolute inset-0 w-4 h-4 bg-ember/20 rounded-full blur-md animate-pulse" />
      </div>
      {/* Label text */}
      <span className="text-[12px] text-moon font-medium tracking-wide">
        {label}
      </span>
      {/* Animated shimmer dots */}
      <div className="flex items-center gap-1 ml-auto">
        {[0, 1, 2].map(i => (
          <div
            key={i}
            className="w-1 h-1 rounded-full bg-ember/60"
            style={{ animation: `thinkingDot 1.4s ease-in-out ${i * 0.2}s infinite` }}
          />
        ))}
      </div>
      <style>{`
        @keyframes thinkingFadeIn { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes thinkingPulse { 0%, 100% { opacity: 0.4; } 50% { opacity: 1; } }
        @keyframes thinkingDot { 0%, 80%, 100% { opacity: 0.3; transform: scale(0.8); } 40% { opacity: 1; transform: scale(1.2); } }
      `}</style>
    </div>
  );
}

function UserBubble({ text, attachments }: { text: string; attachments?: ChatAttachment[] }) {
  return (
    <div className="flex flex-col items-end gap-2">
      {attachments && attachments.length > 0 && (
        <div className="flex flex-wrap gap-1.5 justify-end">
          {attachments.map(a => (
            <img
              key={a.id}
              src={a.dataUrl}
              alt={a.name}
              className="max-h-28 rounded-xl border border-edge cursor-pointer hover:border-moon transition-colors"
              onClick={() => window.open(a.dataUrl, '_blank')}
            />
          ))}
        </div>
      )}
      <div
        className="max-w-[88%] px-3.5 py-2.5 rounded-2xl rounded-tr-sm backdrop-blur-md shadow-lg"
        style={{
          background: 'var(--color-raised)',
          border: '1px solid var(--color-edge)',
        }}
      >
        <p className="text-[13px] text-ink leading-relaxed whitespace-pre-wrap">{text}</p>
      </div>
    </div>
  );
}

function PlanBubble({
  summary,
  steps,
  onOpenFile,
}: {
  summary: string;
  steps: AgentStep[];
  onOpenFile: (path: string) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      {/* Summary row */}
      <div className="flex items-start gap-2.5 px-3 py-2.5 rounded-xl border border-line bg-panel backdrop-blur-md shadow-lg">
        <ListChecks className="w-3.5 h-3.5 text-flare shrink-0 mt-0.5" />
        <div>
          <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-faint mb-1">Plan</p>
          <p className="text-[12px] text-ink leading-snug">{summary}</p>
        </div>
      </div>

      {/* Steps */}
      <div className="flex flex-col gap-1">
        {steps.map((step, i) => {
          const Icon = ACTION_ICON[step.action];
          const StatusIcon = STATUS_ICON[step.status];
          const colorCls = ACTION_COLOR[step.action];
          const isGenerating = step.status === 'generating';
          const applied = step.status === 'applied';
          return (
            <div
              key={step.id}
              className={[
                'flex items-center gap-2.5 px-3 py-2 rounded-lg border transition-colors backdrop-blur-md',
                isGenerating ? 'border-ion/30 bg-ion/5' :
                applied      ? 'border-aurora/20 bg-aurora/10' :
                step.status === 'error' ? 'border-ember/20 bg-ember/10' :
                'border-line bg-panel/60',
              ].join(' ')}
            >
              <span className="font-mono text-[9px] text-faint w-4 shrink-0 text-center">{i + 1}</span>
              <Icon className={`w-3 h-3 shrink-0 ${colorCls}`} />
              <span className="flex-1 font-mono text-[11px] text-moon truncate">{step.filePath}</span>
              <StatusIcon
                className={[
                  'w-3.5 h-3.5 shrink-0',
                  isGenerating ? 'text-ion animate-spin' :
                  applied      ? 'text-aurora' :
                  step.status === 'error' ? 'text-ember' : 'text-faint',
                ].join(' ')}
              />
              {applied && (
                <button
                  onClick={() => onOpenFile(step.filePath)}
                  className="p-0.5 rounded interactive text-faint hover:text-ink"
                  title="Open file"
                >
                  <ExternalLink className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function FileOpBubble({
  filePath, fileAction, fileStatus, fileLines, streaming, text, onOpenFile,
}: {
  filePath?: string;
  fileAction?: AgentStepAction;
  fileStatus?: AgentStepStatus;
  fileLines?: number;
  streaming?: string;
  text?: string;
  onOpenFile: (path: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const action = fileAction ?? 'update';
  const Icon = ACTION_ICON[action];
  const colorCls = ACTION_COLOR[action];
  const isGenerating = fileStatus === 'generating';
  const applied = fileStatus === 'applied';
  const isError = fileStatus === 'error';

  return (
    <div
      className={[
        'rounded-xl border overflow-hidden transition-all backdrop-blur-md shadow-lg',
        isGenerating ? 'border-ion/30 bg-ion/10' :
        applied      ? 'border-aurora/20 bg-aurora/10' :
        isError      ? 'border-ember/20 bg-ember/10' :
        'border-line bg-panel',
      ].join(' ')}
    >
      {/* Header */}
      <div className="flex items-center gap-2 px-3 py-2">
        {isGenerating
          ? <LoaderCircle className="w-3.5 h-3.5 text-ion animate-spin shrink-0" />
          : applied
            ? <CircleCheck className="w-3.5 h-3.5 text-aurora shrink-0" />
            : isError
              ? <CircleX className="w-3.5 h-3.5 text-ember shrink-0" />
              : <Icon className={`w-3.5 h-3.5 shrink-0 ${colorCls}`} />
        }
        <span className={[
          'badge shrink-0',
          action === 'create' ? 'badge-aurora' :
          action === 'delete' ? 'badge-ember' : 'badge-flare',
        ].join(' ')}>
          {ACTION_LABEL[action]}
        </span>
        <span className="flex-1 font-mono text-[11px] text-ink truncate">{filePath}</span>
        {applied && fileLines != null && (
          <span className="font-mono text-[9px] text-faint shrink-0">{fileLines}L</span>
        )}
        {applied && action !== 'delete' && filePath && (
          <button
            onClick={() => onOpenFile(filePath)}
            className="interactive p-0.5 rounded text-faint hover:text-ink shrink-0"
            title="Open"
          >
            <ExternalLink className="w-3 h-3" />
          </button>
        )}
        {(isGenerating || (applied && streaming)) && (
          <button
            onClick={() => setExpanded(v => !v)}
            className="interactive p-0.5 rounded text-faint hover:text-moon shrink-0"
          >
            {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        )}
      </div>

      {/* Error text */}
      {isError && text && (
        <div className="flex items-start gap-2 px-3 pb-2.5">
          <AlertCircle className="w-3 h-3 text-ember shrink-0 mt-0.5" />
          <p className="font-mono text-[11px] text-ember leading-snug">{text}</p>
        </div>
      )}

      {/* Streaming preview */}
      {(isGenerating || applied) && expanded && streaming && (
        <div className="border-t border-line">
          <pre className="p-3 font-mono text-[10px] whitespace-pre-wrap break-all text-faint max-h-52 overflow-auto leading-relaxed">
            {streaming}
          </pre>
        </div>
      )}
    </div>
  );
}

function ToolCallBubble({
  toolName, toolArgs, toolResult,
}: {
  toolName?: string;
  toolArgs?: Record<string, unknown>;
  toolResult?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-xl border border-spectrum/20 bg-spectrum/5 overflow-hidden">
      <button
        onClick={() => setOpen(v => !v)}
        className="interactive w-full flex items-center gap-2 px-3 py-2 hover:bg-spectrum/8 transition-colors"
      >
        <Wrench className="w-3.5 h-3.5 text-spectrum shrink-0" />
        <span className="font-mono text-[11px] text-spectrum flex-1 text-left">{toolName}</span>
        {open
          ? <ChevronUp className="w-3 h-3 text-faint" />
          : <ChevronDown className="w-3 h-3 text-faint" />}
      </button>
      {open && (
        <div className="border-t border-spectrum/10 p-3 flex flex-col gap-2">
          {toolArgs && Object.keys(toolArgs).length > 0 && (
            <div>
              <p className="font-mono text-[9px] text-faint uppercase tracking-wider mb-1">Args</p>
              <pre className="font-mono text-[10px] text-moon whitespace-pre-wrap break-all bg-void/60 rounded-lg p-2 max-h-32 overflow-auto">
                {JSON.stringify(toolArgs, null, 2)}
              </pre>
            </div>
          )}
          {toolResult && (
            <div>
              <p className="font-mono text-[9px] text-faint uppercase tracking-wider mb-1">Result</p>
              <pre className="font-mono text-[10px] text-moon whitespace-pre-wrap break-all bg-void/60 rounded-lg p-2 max-h-40 overflow-auto">
                {toolResult}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ScreenshotBubble({ dataUrl, reason }: { dataUrl?: string; reason?: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      {reason && (
        <div className="flex items-center gap-1.5 font-mono text-[10px] text-faint">
          <Eye className="w-3 h-3 text-ion" />
          <span className="italic">{reason}</span>
        </div>
      )}
      {dataUrl && (
        <img
          src={dataUrl}
          alt="screenshot"
          className="max-h-36 rounded-xl border border-edge cursor-pointer hover:border-moon transition-colors object-cover"
          onClick={() => window.open(dataUrl, '_blank')}
        />
      )}
    </div>
  );
}

function ClarifyBubble({
  question, chosenOption, onAnswer,
}: {
  question: AgentQuestion;
  chosenOption?: string;
  onAnswer: (opt: string) => void;
}) {
  const answered = !!chosenOption;
  return (
    <div className="rounded-xl border border-spectrum/25 bg-panel overflow-hidden">
      <div className="flex items-center gap-2 px-3 py-2.5 border-b border-spectrum/15 bg-spectrum/8">
        <HelpCircle className="w-3.5 h-3.5 text-spectrum shrink-0" />
        <span className="font-mono text-[9px] font-semibold text-spectrum uppercase tracking-[0.14em]">
          One question before I start
        </span>
      </div>
      <div className="px-3 py-3">
        <p className="text-[13px] text-ink leading-snug mb-3 font-medium">{question.question}</p>
        <div className="flex flex-col gap-1.5">
          {question.options.map((opt, i) => (
            <button
              key={i}
              onClick={() => !answered && onAnswer(opt)}
              disabled={answered}
              className={[
                'interactive flex items-center gap-2.5 px-3 py-2 rounded-lg border text-left text-[12px] transition-all',
                answered && chosenOption === opt
                  ? 'border-spectrum bg-spectrum/15 text-ink cursor-default'
                  : answered
                    ? 'border-line bg-raised/30 text-faint cursor-default'
                    : 'border-edge bg-raised/50 text-moon hover:border-spectrum/50 hover:bg-spectrum/8 hover:text-ink',
              ].join(' ')}
            >
              <span className={[
                'w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors',
                answered && chosenOption === opt ? 'border-spectrum' : 'border-edge',
              ].join(' ')}>
                {answered && chosenOption === opt && (
                  <span className="w-1.5 h-1.5 rounded-full bg-spectrum" />
                )}
              </span>
              {opt}
            </button>
          ))}
        </div>
        {!answered && (
          <p className="font-mono text-[10px] text-faint mt-2.5 text-center">
            Select an option to continue
          </p>
        )}
      </div>
    </div>
  );
}

function DoneBubble({ summary }: { summary?: string }) {
  return (
    <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border border-aurora/20 bg-aurora/8">
      <CheckCircle2 className="w-4 h-4 text-aurora shrink-0" />
      <p className="text-[13px] text-aurora leading-snug">{summary ?? 'Done.'}</p>
    </div>
  );
}

function ErrorBubble({ text }: { text?: string }) {
  return (
    <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl border border-ember/25 bg-ember/8">
      <AlertCircle className="w-4 h-4 text-ember shrink-0 mt-0.5" />
      <p className="text-[13px] text-ember leading-snug">{text ?? 'Something went wrong.'}</p>
    </div>
  );
}

// ─── Message renderer ─────────────────────────────────────────────────────────

function MessageBubble({
  msg, onAnswer, onOpenFile, filesRef, steps,
}: {
  msg: AgentMessage;
  onAnswer: (msgId: string, opt: string) => void;
  onOpenFile: (path: string) => void;
  filesRef: React.MutableRefObject<FileItem[]>;
  steps: AgentStep[];
}) {
  switch (msg.kind) {
    case 'user':
      return <UserBubble text={msg.text ?? ''} attachments={(msg as any).attachments} />;
    case 'thinking':
      return <ThinkingBubble label={msg.thinkingLabel} />;
    case 'plan':
      return <PlanBubble summary={msg.planSummary ?? ''} steps={steps} onOpenFile={onOpenFile} />;
    case 'file_op':
      return (
        <FileOpBubble
          filePath={msg.filePath}
          fileAction={msg.fileAction}
          fileStatus={msg.fileStatus}
          fileLines={msg.fileLines}
          streaming={msg.streaming}
          text={msg.text}
          onOpenFile={onOpenFile}
        />
      );
    case 'tool_call':
      return <ToolCallBubble toolName={msg.toolName} toolArgs={msg.toolArgs} toolResult={msg.toolResult} />;
    case 'screenshot':
      return <ScreenshotBubble dataUrl={msg.screenshotDataUrl} reason={msg.text} />;
    case 'clarify':
      return (
        <ClarifyBubble
          question={msg.question!}
          chosenOption={msg.chosenOption}
          onAnswer={opt => onAnswer(msg.id, opt)}
        />
      );
    case 'done':
      return <DoneBubble summary={msg.summary} />;
    case 'error':
      return <ErrorBubble text={msg.text} />;
    default:
      return null;
  }
}

// ─── Main panel ───────────────────────────────────────────────────────────────

export const AgentPanel: React.FC<AgentPanelProps> = ({
  files,
  activeFile,
  providers,
  selectedProvider,
  onSelectProvider,
  onSelectModel,
  onOpenSettings,
  onWriteFile,
  onDeleteFilePath,
  onSelectFile,
  mcpServers = [],
  caveman = false,
  reopenSession,
  onOpenChat,
  onClearProject,
}) => {
  const { user } = useAuth();
  const { managedModels } = usePlatform();
  const [task, setTask]               = useState('');
  const [freeInfo, setFreeInfo]       = useState<{ modelId: string; provider?: string } | null>(null);
  const [freeLoaded, setFreeLoaded]   = useState(false);
  const [phase, setPhase]             = useState<AgentPhase>('idle');
  const [messages, setMessages]       = useState<AgentMessage[]>([]);
  const [steps, setSteps]             = useState<AgentStep[]>([]);
  const [snapshotCount, setSnapshotCount] = useState(0);
  const [sessionUsage, setSessionUsage]   = useState<UsageAccumulator>(createUsageAccumulator);
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [isCapturing, setIsCapturing] = useState(false);
  const [sessionId, setSessionId] = useState(() => agentUid());
  const [historyOpen, setHistoryOpen] = useState(false);
  const [sessions, setSessions] = useState<HistorySession<AgentSessionData>[]>([]);
  const [projectOpen, setProjectOpen] = useState(false);
  const [editingFile, setEditingFile] = useState<FileItem | null>(null);
  const [uploading, setUploading] = useState(false);

  const folderInputRef = useRef<HTMLInputElement>(null);

  const controllerRef        = useRef<AbortController | null>(null);
  const filesRef             = useRef(files);
  const snapshotsRef         = useRef<FileSnapshot[]>([]);
  const bottomRef            = useRef<HTMLDivElement>(null);
  const textareaRef          = useRef<HTMLTextAreaElement>(null);
  const fileInputRef         = useRef<HTMLInputElement>(null);
  const questionResolverRef  = useRef<((answer: string) => void) | null>(null);

  const isRunning = phase === 'planning' || phase === 'executing' || phase === 'clarifying';

  // Track the admin-designated free model so the VIP lock screen can offer it.
  useEffect(() => {
    let cancelled = false;
    FreeModelService.getInfo()
      .then(info => { if (!cancelled) { setFreeInfo(info ? { modelId: info.modelId, provider: info.provider } : null); setFreeLoaded(true); } })
      .catch(() => { if (!cancelled) setFreeLoaded(true); });
    return () => { cancelled = true; };
  }, [selectedProvider, providers]);

  useEffect(() => { filesRef.current = files; }, [files]);
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  // Persist the session to Firebase on every change — including during a run.
  useEffect(() => {
    if (messages.length === 0) return;
    FirebaseHistoryService.save<AgentSessionData>('agent', {
      id: sessionId,
      title: FirebaseHistoryService.titleFrom(messages.find(m => m.kind === 'user')?.text || ''),
      updatedAt: Date.now(),
      data: { messages, steps },
    });
  }, [messages, steps, sessionId]);

  // Restore the most recent session on mount from Firebase.
  useEffect(() => {
    if (messages.length > 0) return;
    FirebaseHistoryService.list<AgentSessionData>('agent').then((recent) => {
      if (recent.length > 0 && recent[0].data.messages?.length > 0) {
        setSessionId(recent[0].id);
        setMessages(recent[0].data.messages || []);
        setSteps(recent[0].data.steps || []);
      }
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const openHistory = useCallback(() => {
    FirebaseHistoryService.list<AgentSessionData>('agent').then(setSessions);
    setHistoryOpen(v => !v);
  }, []);

  // Load a session reopened from the History tab.
  useEffect(() => {
    if (reopenSession?.session) {
      const data = reopenSession.session.data;
      setSessionId(reopenSession.session.id);
      setMessages(data.messages || []);
      setSteps(data.steps || []);
      snapshotsRef.current = [];
      setSnapshotCount(0);
      setSessionUsage(createUsageAccumulator());
      setPhase('idle');
    }
  }, [reopenSession?.nonce]);

  const loadSession = useCallback((s: HistorySession<AgentSessionData>) => {
    if (isRunning) return;
    setSessionId(s.id);
    setMessages(s.data.messages || []);
    setSteps(s.data.steps || []);
    snapshotsRef.current = [];
    setSnapshotCount(0);
    setSessionUsage(createUsageAccumulator());
    setPhase('idle');
    setHistoryOpen(false);
  }, [isRunning]);

  const deleteSession = useCallback((id: string) => {
    FirebaseHistoryService.remove('agent', id);
    FirebaseHistoryService.list<AgentSessionData>('agent').then(setSessions);
    if (id === sessionId) { setSessionId(agentUid()); setMessages([]); setSteps([]); }
  }, [sessionId]);

  const pushMessage = useCallback((msg: AgentMessage) => {
    setMessages(prev => {
      const idx = prev.findIndex(m => m.id === msg.id);
      if (idx >= 0) {
        const next = [...prev]; next[idx] = msg; return next;
      }
      if (msg.kind === 'thinking' && !msg.thinkingLabel) return prev;
      return [...prev, msg];
    });
  }, []);

  const applyStep = useCallback((step: AgentStep, content: string) => {
    const existing = findFileByPath(filesRef.current, step.filePath);
    snapshotsRef.current.push({
      path: step.filePath,
      existed: !!existing,
      previousContent: existing?.content ?? '',
    });
    setSnapshotCount(snapshotsRef.current.length);
    if (step.action === 'delete') { onDeleteFilePath(step.filePath); return; }
    const written = onWriteFile(step.filePath, content);
    if (written && step.action === 'create') onSelectFile(written);
  }, [onDeleteFilePath, onWriteFile, onSelectFile]);

  const handleQuestion = useCallback((q: AgentQuestion): Promise<string> =>
    new Promise(resolve => { questionResolverRef.current = answer => { questionResolverRef.current = null; resolve(answer); }; }),
  []);

  const handleClarifyAnswer = useCallback((msgId: string, opt: string) => {
    setMessages(prev => prev.map(m => m.id === msgId ? { ...m, chosenOption: opt } : m));
    questionResolverRef.current?.(opt);
  }, []);

  const handleRequestScreenshot = useCallback(async (): Promise<ChatAttachment | null> => {
    try { return await captureScreenAttachment(); } catch { return null; }
  }, []);

  const handleRun = useCallback(async () => {
    const prompt = task.trim();
    if (!prompt || isRunning) return;

    // Agent-mode model policy: ONLY the free model (or local Ollama) works
    // for users without the VIP/staff role.
    const cfg = providers[selectedProvider];
    let freeModelId: string | null = null;
    try {
      const info = await FreeModelService.getInfo();
      freeModelId = info?.modelId ?? null;
    } catch { /* treat as no free model */ }
    if (!agentModelAllowed({ role: user?.role, providerId: selectedProvider, modelId: cfg?.selectedModel, freeModelId })) {
      pushMessage({
        id: 'um_' + Math.random().toString(36).substring(2, 9),
        kind: 'error', time: new Date(),
        text: 'This model is Chat-only. In Agent mode you can use the FREE model, or contact ZeyAD to upgrade to Pro.',
      });
      return;
    }

    setMessages(prev => [...prev, {
      id: 'um_' + Math.random().toString(36).substring(2, 9),
      kind: 'user', time: new Date(), text: prompt,
    }]);
    setSteps([]);
    setSessionUsage(createUsageAccumulator());

    const controller = new AbortController();
    controllerRef.current = controller;
    const currentAttachments = attachments;

    AgentService.runTask({
      providerId: selectedProvider, providers, task: prompt,
      files: filesRef.current, attachments: currentAttachments,
      activeFilePath: activeFile?.path, mcpServers,
      caveman,
      signal: controller.signal,
      onPhase: setPhase, onLog: () => {},
      onUsage: usage => setSessionUsage(prev => { const n = { ...prev }; accumulateUsage(n, usage); return n; }),
      onPlan: (plan: AgentPlan) => setSteps(plan.steps),
      onApplyStep: applyStep,
      onStepUpdate: (stepId, patch) => setSteps(prev => prev.map(s => s.id === stepId ? { ...s, ...patch } : s)),
      onStepChunk: () => {},
      onMessage: pushMessage,
      onQuestion: handleQuestion,
      onRequestScreenshot: handleRequestScreenshot,
    }).finally(() => { controllerRef.current = null; });

    setTask('');
    setAttachments([]);
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
  }, [activeFile?.path, applyStep, attachments, caveman, handleQuestion, handleRequestScreenshot, isRunning, mcpServers, providers, pushMessage, selectedProvider, task, user?.role]);

  const handleStop = useCallback(() => { controllerRef.current?.abort(); }, []);

  // Import a local project folder into the workspace (text files only).
  const handleFolderUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = Array.from(e.target.files || []);
    e.target.value = '';
    if (list.length === 0) return;
    setUploading(true);
    try {
      let imported = 0;
      for (const file of list) {
        const rel = (file as any).webkitRelativePath as string || file.name;
        if (UPLOAD_SKIP_RE.test(rel) || BINARY_EXT_RE.test(rel)) continue;
        if (file.size > 512 * 1024) continue; // skip anything over 512 KB
        const parts = rel.split('/');
        if (parts.length > 1) parts.shift(); // drop the root folder name
        const path = parts.join('/');
        if (!path || path.startsWith('.')) continue;
        try {
          const text = await file.text();
          onWriteFile(path, text);
          imported++;
        } catch { /* unreadable file — skip */ }
      }
      if (imported === 0) {
        pushMessage({
          id: 'um_' + Math.random().toString(36).substring(2, 9),
          kind: 'error', time: new Date(),
          text: 'No importable text files found in that folder (binaries, node_modules and .git are skipped).',
        });
      }
    } finally {
      setUploading(false);
    }
  }, [onWriteFile, pushMessage]);

  const addAttachments = (next: ChatAttachment[]) => {
    if (!next.length) return;
    setAttachments(prev => [...prev, ...next].slice(0, 4));
  };
  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files?.length) return;
    try { addAttachments(await attachmentsFromFiles(e.target.files)); } finally { e.target.value = ''; }
  };
  const handleScreenshot = async () => {
    if (isCapturing) return;
    setIsCapturing(true);
    try { addAttachments([await captureScreenAttachment()]); }
    catch (err: any) { if (err?.name !== 'AbortError') console.error(err); }
    finally { setIsCapturing(false); }
  };

  const handleUndoAll = useCallback(() => {
    const snaps = [...snapshotsRef.current].reverse();
    if (!snaps.length) return;
    for (const s of snaps) s.existed ? onWriteFile(s.path, s.previousContent) : onDeleteFilePath(s.path);
    snapshotsRef.current = [];
    setSnapshotCount(0);
    setMessages(prev => [...prev, {
      id: 'um_' + Math.random().toString(36).substring(2, 9),
      kind: 'done', time: new Date(),
      summary: `Reverted ${snaps.length} file${snaps.length !== 1 ? 's' : ''}.`,
    }]);
  }, [onDeleteFilePath, onWriteFile]);

  const handleClear = useCallback(() => {
    if (isRunning) return;
    setPhase('idle'); setMessages([]); setSteps([]);
    snapshotsRef.current = []; setSnapshotCount(0); setSessionUsage(createUsageAccumulator());
    setSessionId(agentUid());
    setHistoryOpen(false);
  }, [isRunning]);

  const config      = providers[selectedProvider];
  // Show only the user-facing display name — never the internal model ID.
  const modelLabel  = (() => {
    const id = config?.selectedModel;
    if (!id) return 'Model';
    const platform = managedModels.find(m => m.id === id);
    if (platform) return platform.name;
    const builtin = AVAILABLE_MODELS.find(m => m.id === id);
    if (builtin) return builtin.name;
    return id.split('/').pop()?.replace(/[-_]+/g, ' ') || 'Model';
  })();
  const hasSession  = messages.length > 0;
  const fileCount   = FsService.getAllFilesFlat(files).length;

  // ── VIP lock screen ────────────────────────────────────────────────
  // Non-VIP users with a non-free model selected see a lock page instead of
  // the agent. Only the FREE model (or local Ollama) bypasses it.
  const agentLocked = freeLoaded &&
    !agentModelAllowed({
      role: user?.role,
      providerId: selectedProvider,
      modelId: config?.selectedModel,
      freeModelId: freeInfo?.modelId ?? null,
    });

  if (agentLocked) {
    return (
      <div className="h-full flex flex-col text-ink select-none overflow-hidden">
        <PanelMast
          eyebrow="Observatory · agent"
          title="Build with intent"
          accent="flare"
        />
        <div className="flex-1 flex items-center justify-center px-6 overflow-y-auto panel-scroll">
          <div className="max-w-md text-center boot boot-d3 py-8">
            <div className="w-16 h-16 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-300 flex items-center justify-center mx-auto mb-5">
              <Lock className="w-7 h-7" />
            </div>
            <h2
              className="text-[clamp(1.6rem,3.5vw,2.2rem)] font-semibold leading-[1.1] text-ink mb-3 tracking-tight"
              style={{ fontFamily: '"IBM Plex Sans", sans-serif' }}
            >
              Agent mode is locked
            </h2>
            <p className="text-[13px] text-moon leading-relaxed mb-2">
              The selected model <span className="font-mono text-[12px] text-flare">{modelLabel}</span> is
              available in <span className="text-ink font-medium">Normal Chat</span> only.
            </p>
            <p className="text-[13px] text-moon leading-relaxed mb-1">
              Upgrade to <span className="inline-block px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-mono text-[11px] font-bold uppercase tracking-wider border border-amber-500/30">Pro</span>{' '}
              to unlock <span className="text-ink font-medium">every model</span> in Agent mode.
            </p>
            <p className="text-[12px] text-faint leading-relaxed mb-6">
              To upgrade your account, contact the site owner — <span className="text-ion font-semibold">ZeyAD</span>.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-2">
              {freeInfo && (
                <button
                  onClick={() => {
                    if (freeInfo.provider) onSelectProvider(freeInfo.provider as AIProviderId);
                    onSelectModel(freeInfo.provider ? (freeInfo.provider as AIProviderId) : selectedProvider, freeInfo.modelId);
                  }}
                  className="interactive btn btn-primary px-4 py-2 text-xs flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Use the FREE model
                </button>
              )}
              {onOpenChat && (
                <button
                  onClick={onOpenChat}
                  className="interactive btn btn-ghost px-4 py-2 text-xs flex items-center gap-1.5 border border-line"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  Open Normal Chat
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Helper: greeting based on time of day
  const getGreeting = () => {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    return 'Good evening';
  };

  return (
    <div className="h-full flex flex-col relative overflow-hidden">

      {/* ── History dropdown ── */}
      {historyOpen && (
        <div className="absolute right-5 top-4 z-30 w-72 rounded-xl border border-line bg-panel/95 backdrop-blur-md shadow-xl overflow-hidden">
          <div className="px-3 py-2 border-b border-line font-mono text-[9px] uppercase tracking-[0.14em] text-faint">
            Past agent sessions
          </div>
          {sessions.length === 0 ? (
            <p className="px-3 py-4 font-mono text-[11px] text-faint text-center">
              No history yet — sessions save automatically.
            </p>
          ) : (
            <div className="max-h-72 overflow-y-auto panel-scroll">
              {sessions.map(s => (
                <div
                  key={s.id}
                  className={`group flex items-center gap-2 px-3 py-2 border-b border-line/50 last:border-0 hover:bg-raised/50 transition-colors ${s.id === sessionId ? 'bg-flare/8' : ''}`}
                >
                  <button
                    onClick={() => loadSession(s)}
                    className="flex-1 min-w-0 text-left"
                  >
                    <p className="text-[12px] text-ink truncate">{s.title}</p>
                    <p className="font-mono text-[9px] text-faint">
                      {timeAgo(s.updatedAt)} · {(s.data.messages || []).length} messages
                      {(s.data.steps || []).length > 0 ? ` · ${(s.data.steps || []).length} file ops` : ''}
                    </p>
                  </button>
                  <button
                    onClick={() => deleteSession(s.id)}
                    aria-label="Delete session"
                    className="opacity-0 group-hover:opacity-100 p-1 rounded text-faint hover:text-ember transition-all shrink-0"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Main Scrollable Area ── */}
      <div className="flex-1 overflow-y-auto min-h-0 panel-scroll relative">
        {projectOpen && (
          <div className="absolute inset-0 z-20 flex">
            <ProjectTree
              files={files}
              onOpenFile={f => setEditingFile(f)}
              onUploadClick={() => folderInputRef.current?.click()}
              uploading={uploading}
              onCreateFile={path => onWriteFile(path, '')}
              onDeleteFile={f => onDeleteFilePath(f.path)}
              onClearProject={onClearProject}
            />
            <div className="flex-1 bg-black/40" onClick={() => setProjectOpen(false)} />
          </div>
        )}

      {/* ── Thread ── */}
        {hasSession ? (
          <div className="px-5 pt-4 pb-4 flex flex-col gap-3 max-w-2xl mx-auto w-full">
            {messages.map((msg, i) => (
              <div
                key={msg.id}
                className="thread-item"
                style={{ animationDelay: `${Math.min(i, 6) * 35}ms` }}
              >
                <MessageBubble
                  msg={msg}
                  onAnswer={handleClarifyAnswer}
                  onOpenFile={path => {
                    const f = findFileByPath(filesRef.current, path);
                    if (f) onSelectFile(f);
                  }}
                  filesRef={filesRef}
                  steps={steps}
                />
              </div>
            ))}

            {/* Usage footer */}
            {sessionUsage.requests > 0 && (
              <div className="flex items-center gap-1.5 font-mono text-[10px] text-faint pt-1 pb-1">
                <Zap className="w-3 h-3 text-flare/40" />
                <span>
                  {formatTokenCount(sessionUsage.inputTokens)} in
                  {' · '}
                  {formatTokenCount(sessionUsage.outputTokens)} out
                  {' · '}
                  {sessionUsage.requests} call{sessionUsage.requests !== 1 ? 's' : ''}
                </span>
              </div>
            )}

            {/* Active phase indicator */}
            {isRunning && (
              <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl border border-flare/20 bg-flare/5">
                <LoaderCircle className="w-3.5 h-3.5 text-flare animate-spin shrink-0" />
                <span className="font-mono text-[11px] text-flare">
                  {phase === 'planning' ? 'Planning steps…' :
                   phase === 'clarifying' ? 'Waiting for your answer…' :
                   'Executing…'}
                </span>
                <div className="flex-1" />
                <button
                  onClick={handleStop}
                  className="interactive px-2 py-0.5 rounded-md font-mono text-[10px] text-ember hover:bg-ember/10 border border-ember/20 hover:border-ember/40 transition-colors"
                >
                  Stop
                </button>
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        ) : (
          /* ── Empty state ── */
          <div className="h-full flex flex-col items-center justify-center px-6 pb-8">
            {/* Background glow */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-[#ef233c]/[0.04] rounded-full blur-[120px] pointer-events-none" />
            <div className="relative z-10 max-w-2xl w-full text-center animate-fade-up">
              <div className="mb-8">
                <FadeHeading
                  line1={`${getGreeting()}, let's build`}
                  line2="What should we create?"
                  highlight="create"
                  delay={100}
                />
              </div>
              <p className="text-[13px] text-zinc-600 mb-8" style={{ opacity: 1, transition: 'opacity 0.6s ease 0.8s' }}>
                The agent plans steps and edits your files directly. {fileCount > 0 && <span className="text-zinc-500">{fileCount} file{fileCount !== 1 ? 's' : ''} in workspace.</span>}
              </p>

              {/* Quick-start prompt cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
                {[
                  { text: 'Build a responsive landing page with dark theme', label: 'Build' },
                  { text: 'Create a to-do list schedule for a project task', label: 'Schedule Task' },
                  { text: 'How does AI work in a technical capacity', label: 'Personal Project' },
                ].map((prompt, i) => (
                  <button
                    key={i}
                    onClick={() => { setTask(prompt.text); textareaRef.current?.focus(); }}
                    className="group text-left p-4 rounded-xl bg-white/[0.03] border border-white/[0.08] hover:bg-white/[0.06] hover:border-[#ef233c]/20 transition-all duration-200"
                    style={{ animationDelay: `${120 + i * 60}ms` }}
                  >
                    <p className="text-[13px] text-zinc-400 leading-relaxed mb-4 line-clamp-2">{prompt.text}</p>
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-medium text-zinc-600">{prompt.label}</span>
                      <span className="text-[10px] text-zinc-700 opacity-0 group-hover:opacity-100 transition-opacity group-hover:text-[#ef233c]">↗</span>
                    </div>
                  </button>
                ))}
              </div>

              <div className="flex flex-col items-center gap-4 mt-4">
                <GlowButton label="Start Building" size="md" onClick={() => handleRun()} />
                <button className="inline-flex items-center gap-1.5 text-[12px] text-zinc-600 hover:text-zinc-400 transition-colors">
                  <Sparkles className="w-3 h-3" />
                  Agent mode — edits your files
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ══ Floating Composer ══ */}
      <div className={`${hasSession ? 'px-5 pb-5 pt-2' : 'px-5 pb-5'} max-w-2xl mx-auto w-full`}>

        {/* Attachment thumbnails */}
        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-2">
            {attachments.map(att => (
              <div key={att.id} className="relative group">
                <img
                  src={att.dataUrl}
                  alt={att.name}
                  className="w-12 h-12 object-cover rounded-lg border border-white/10 hover:border-white/20 transition-colors cursor-pointer"
                  onClick={() => window.open(att.dataUrl, '_blank')}
                />
                <button
                  onClick={() => setAttachments(prev => prev.filter(a => a.id !== att.id))}
                  className="absolute -top-1.5 -right-1.5 w-4 h-4 bg-[#ef233c] text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                  aria-label="Remove attachment"
                >
                  <span className="text-[8px] font-bold">×</span>
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="obs-composer relative" aria-busy={isRunning}>
          <textarea
            ref={textareaRef}
            rows={1}
            value={task}
            disabled={isRunning}
            aria-label="Describe what to build or change"
            onChange={e => {
              setTask(e.target.value);
              e.target.style.height = 'auto';
              e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`;
            }}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleRun(); }
            }}
            onPaste={e => {
              const imgs = Array.from(e.clipboardData.items)
                .filter(i => i.kind === 'file' && i.type.startsWith('image/'))
                .map(i => i.getAsFile())
                .filter((f): f is File => !!f);
              if (imgs.length) { e.preventDefault(); attachmentsFromFiles(imgs).then(addAttachments); }
            }}
            placeholder="Describe what to build or change…"
            className="obs-composer__textarea !pr-24"
          />

          <div className="flex items-center px-3 pb-3 pt-1 gap-1.5">
            {/* Attach file */}
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={isRunning}
              aria-label="Attach image"
              className="interactive p-2 rounded-lg text-zinc-600 hover:text-zinc-400 hover:bg-white/[0.05] transition-colors disabled:opacity-35"
            >
              <Paperclip className="w-4 h-4" />
            </button>

            {/* Screenshot */}
            <button
              onClick={handleScreenshot}
              disabled={isRunning || isCapturing}
              aria-label="Capture screenshot"
              className={[
                'interactive p-2 rounded-lg transition-colors',
                isCapturing
                  ? 'text-[#ef233c] animate-pulse'
                  : 'text-zinc-600 hover:text-zinc-400 hover:bg-white/[0.05] disabled:opacity-35',
              ].join(' ')}
            >
              <Camera className="w-4 h-4" />
            </button>

            {/* Project toggle */}
            <button
              onClick={() => setProjectOpen(v => !v)}
              className={`interactive p-2 rounded-lg transition-colors ${projectOpen ? 'text-[#ef233c] bg-[#ef233c]/10' : 'text-zinc-600 hover:text-zinc-400 hover:bg-white/[0.05]'}`}
              title="Browse project files"
            >
              <FolderOpen className="w-4 h-4" />
            </button>

            {/* History toggle */}
            <button
              onClick={openHistory}
              className={`interactive p-2 rounded-lg transition-colors ${historyOpen ? 'text-[#ef233c] bg-[#ef233c]/10' : 'text-zinc-600 hover:text-zinc-400 hover:bg-white/[0.05]'}`}
              title="Session history"
            >
              <HistoryIcon className="w-4 h-4" />
            </button>

            {/* New Agent */}
            <button
              onClick={handleClear}
              className="interactive p-2 rounded-lg text-zinc-600 hover:text-zinc-400 hover:bg-white/[0.05] transition-colors"
              title="New agent session"
            >
              <Plus className="w-4 h-4" />
            </button>

            {/* Undo */}
            {hasSession && snapshotCount > 0 && (
              <button
                onClick={handleUndoAll}
                className="interactive p-2 rounded-lg text-zinc-600 hover:text-zinc-400 hover:bg-white/[0.05] transition-colors"
                title={`Undo ${snapshotCount} file change${snapshotCount !== 1 ? 's' : ''}`}
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}

            {/* Model selector */}
            <ModelSwitcher
              providers={providers}
              selectedProvider={selectedProvider}
              onSelectProvider={onSelectProvider}
              onSelectModel={onSelectModel}
              onOpenSettings={onOpenSettings}
              direction="up"
              mode="agent"
            />

            <div className="flex-1" />

            {/* Stop / Send */}
            {isRunning ? (
              <button
                onClick={handleStop}
                className="interactive flex items-center justify-center w-9 h-9 rounded-lg border border-[#ef233c]/30 bg-[#ef233c]/10 text-[#ef233c] hover:bg-[#ef233c]/20 transition-colors"
                aria-label="Stop agent"
              >
                <CircleStop className="w-4 h-4" />
              </button>
            ) : (
              <button
                onClick={handleRun}
                disabled={!task.trim() && attachments.length === 0}
                aria-label="Run agent"
                title="Send"
                className="interactive w-9 h-9 rounded-lg p-0 flex items-center justify-center disabled:opacity-50 transition-colors"
                style={{ background: 'linear-gradient(135deg, #ef233c 0%, #d91c33 100%)', color: '#FFFFFF' }}
              >
                <Send size={18} style={{ color: '#FFFFFF' }} strokeWidth={2.25} />
              </button>
            )}
          </div>
        </div>

        {/* Usage footer */}
        {sessionUsage.requests > 0 && (
          <div className="flex items-center gap-1.5 font-mono text-[10px] text-zinc-600 mt-1.5 px-0.5">
            <Zap className="w-3 h-3 text-[#ef233c]/40" />
            <span>
              {formatTokenCount(sessionUsage.inputTokens)} in
              {' · '}
              {formatTokenCount(sessionUsage.outputTokens)} out
              {' · '}
              {sessionUsage.requests} call{sessionUsage.requests !== 1 ? 's' : ''}
            </span>
          </div>
        )}
      </div>

            {/* ── File editor ── */}
      {editingFile && (
        <FileEditorModal
          path={editingFile.path}
          initialContent={editingFile.content || ''}
          onSave={(p, c) => { onWriteFile(p, c); }}
          onClose={() => setEditingFile(null)}
        />
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        multiple
        hidden
        onChange={handleFilesSelected}
      />

      <input
        ref={folderInputRef}
        type="file"
        multiple
        hidden
        onChange={handleFolderUpload}
        {...({ webkitdirectory: 'true', directory: 'true' } as any)}
      />
    </div>
  );
};
