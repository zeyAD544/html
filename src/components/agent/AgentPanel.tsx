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
  Eraser,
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

// ─── Bubble sub-components ────────────────────────────────────────────────────

function ThinkingBubble({ label }: { label?: string }) {
  if (!label) return null;
  return (
    <div className="flex items-center gap-2.5 px-1 py-1">
      <LoaderCircle className="w-3.5 h-3.5 text-faint animate-spin shrink-0" />
      <span className="font-mono text-[11px] text-faint italic">{label}</span>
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
}) => {
  const [task, setTask]               = useState('');
  const [phase, setPhase]             = useState<AgentPhase>('idle');
  const [messages, setMessages]       = useState<AgentMessage[]>([]);
  const [steps, setSteps]             = useState<AgentStep[]>([]);
  const [snapshotCount, setSnapshotCount] = useState(0);
  const [sessionUsage, setSessionUsage]   = useState<UsageAccumulator>(createUsageAccumulator);
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [isCapturing, setIsCapturing] = useState(false);

  const controllerRef        = useRef<AbortController | null>(null);
  const filesRef             = useRef(files);
  const snapshotsRef         = useRef<FileSnapshot[]>([]);
  const bottomRef            = useRef<HTMLDivElement>(null);
  const textareaRef          = useRef<HTMLTextAreaElement>(null);
  const fileInputRef         = useRef<HTMLInputElement>(null);
  const questionResolverRef  = useRef<((answer: string) => void) | null>(null);

  useEffect(() => { filesRef.current = files; }, [files]);
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  const isRunning = phase === 'planning' || phase === 'executing' || phase === 'clarifying';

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

  const handleRun = useCallback(() => {
    const prompt = task.trim();
    if (!prompt || isRunning) return;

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
  }, [activeFile?.path, applyStep, attachments, handleQuestion, handleRequestScreenshot, isRunning, mcpServers, providers, pushMessage, selectedProvider, task]);

  const handleStop = useCallback(() => { controllerRef.current?.abort(); }, []);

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
  }, [isRunning]);

  const config      = providers[selectedProvider];
  const modelLabel  = config?.selectedModel || config?.name || 'Model';
  const hasSession  = messages.length > 0;
  const fileCount   = FsService.getAllFilesFlat(files).length;

  return (
    <div className="h-full flex flex-col text-ink select-none overflow-hidden">

      {/* ── Header ── */}
      <PanelMast
        eyebrow="Observatory · agent"
        title="Build with intent"
        accent="flare"
        action={
          hasSession && !isRunning ? (
            <div className="flex items-center gap-2">
              {snapshotCount > 0 && (
                <button
                  onClick={handleUndoAll}
                  className="interactive flex items-center gap-1.5 font-mono text-[10px] text-faint hover:text-moon"
                >
                  <RotateCcw className="w-3 h-3" />
                  Undo {snapshotCount}
                </button>
              )}
              <button
                onClick={handleClear}
                className="interactive flex items-center gap-1.5 font-mono text-[10px] text-faint hover:text-moon"
              >
                <Eraser className="w-3 h-3" />
                New
              </button>
            </div>
          ) : undefined
        }
      />

      {/* ── Thread ── */}
      <div className="flex-1 overflow-y-auto min-h-0 panel-scroll">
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
            <div ref={bottomRef} />
          </div>
        ) : (
          /* ── Empty state ── */
          <div className="h-full flex items-center px-8 py-10">
            <div className="max-w-sm boot boot-d3">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ion mb-4">
                {fileCount} file{fileCount !== 1 ? 's' : ''} in workspace
              </p>
              <h2
                className="text-[clamp(1.6rem,3.5vw,2.2rem)] font-semibold leading-[1.1] text-ink mb-3 tracking-tight"
                style={{ fontFamily: '"IBM Plex Sans", sans-serif' }}
              >
                What should we build?
              </h2>
              <p className="text-[13px] text-moon leading-relaxed">
                Describe a feature, fix, or redesign. The agent will plan steps and edit your files directly.
              </p>
              <ul className="mt-5 flex flex-col gap-2">
                <li className="flex items-center gap-2.5 font-mono text-[11px] text-faint">
                  <span className="w-1.5 h-1.5 rounded-full bg-flare shrink-0" />
                  Enter to run · Shift+Enter for new line
                </li>
                <li className="flex items-center gap-2.5 font-mono text-[11px] text-faint">
                  <span className="w-1.5 h-1.5 rounded-full bg-spectrum shrink-0" />
                  Attach screenshots for visual context
                </li>
                <li className="flex items-center gap-2.5 font-mono text-[11px] text-faint">
                  <span className="w-1.5 h-1.5 rounded-full bg-ion shrink-0" />
                  Paste images directly into the composer
                </li>
              </ul>
            </div>
          </div>
        )}
      </div>

      {/* ── Composer ── */}
      <div className="shrink-0 px-5 pb-4 pt-2 max-w-2xl mx-auto w-full">

        {/* Attachment strip */}
        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-2">
            {attachments.map(att => (
              <div key={att.id} className="relative group">
                <img
                  src={att.dataUrl}
                  alt={att.name}
                  className="w-12 h-12 object-cover rounded-lg border border-edge/70 cursor-pointer hover:border-moon transition-colors"
                  onClick={() => window.open(att.dataUrl, '_blank')}
                />
                <button
                  onClick={() => setAttachments(prev => prev.filter(a => a.id !== att.id))}
                  className="absolute -top-1 -right-1 w-4 h-4 bg-ember text-void rounded-full flex items-center justify-center hover:brightness-110 transition-all"
                  aria-label="Remove attachment"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Composer card */}
        <div className="obs-composer overflow-hidden" aria-busy={isRunning}>
          <textarea
            ref={textareaRef}
            rows={2}
            value={task}
            disabled={isRunning}
            aria-label="Describe what to build or change"
            onChange={e => {
              setTask(e.target.value);
              e.target.style.height = 'auto';
              e.target.style.height = `${Math.min(e.target.scrollHeight, 192)}px`;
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
            className="obs-composer__textarea"
          />

          {/* Toolbar row */}
          <div className="flex items-center px-3 pb-3 pt-1 gap-1.5">
            {/* Attach file */}
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={isRunning}
              aria-label="Attach image"
              className="interactive flex items-center justify-center w-8 h-8 rounded-lg text-faint hover:text-moon hover:bg-raised/50 disabled:opacity-35 transition-colors border border-transparent hover:border-line"
            >
              <Paperclip className="w-3.5 h-3.5" />
            </button>

            {/* Screenshot */}
            <button
              onClick={handleScreenshot}
              disabled={isRunning || isCapturing}
              aria-label="Capture screenshot"
              className={[
                'interactive flex items-center justify-center w-8 h-8 rounded-lg border border-transparent transition-colors',
                isCapturing
                  ? 'text-ion animate-ai-pulse'
                  : 'text-faint hover:text-moon hover:bg-raised/50 hover:border-line disabled:opacity-35',
              ].join(' ')}
            >
              <Camera className="w-3.5 h-3.5" />
            </button>

            {/* Model selector */}
            <button
              onClick={onOpenSettings}
              aria-label={`Model: ${modelLabel}. Open settings.`}
              className="interactive flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-mono text-[11px] text-flare hover:text-nova hover:bg-flare/8 transition-colors ml-0.5"
            >
              <span>{modelLabel}</span>
              <ChevronDownIcon className="w-3 h-3 opacity-60" />
            </button>

            <div className="flex-1" />

            {/* Stop / Send */}
            {isRunning ? (
              <button
                onClick={handleStop}
                className="interactive flex items-center justify-center w-9 h-9 rounded-lg border border-ember/30 bg-ember/10 text-ember hover:bg-ember/20 transition-colors"
                aria-label="Stop agent"
              >
                <CircleStop className="w-4 h-4" />
              </button>
            ) : (
              <button
                onClick={handleRun}
                disabled={!task.trim() && attachments.length === 0}
                aria-label="Run agent"
                className="interactive btn btn-primary w-9 h-9 rounded-lg p-0 disabled:opacity-30"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Sub-label */}
        <div className="flex items-center gap-1.5 mt-1.5 px-0.5">
          <Monitor className="w-3 h-3 text-faint/50" />
          <span className="font-mono text-[10px] text-faint">
            {config?.name ?? 'Provider'} · local workspace
          </span>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        multiple
        hidden
        onChange={handleFilesSelected}
      />
    </div>
  );
};
