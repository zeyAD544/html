export type AgentStepAction = 'create' | 'update' | 'delete';

export type AgentStepStatus = 'pending' | 'generating' | 'applied' | 'error' | 'skipped';

export interface AgentStep {
  id: string;
  title: string;
  description: string;
  filePath: string;
  action: AgentStepAction;
  status: AgentStepStatus;
  error?: string;
  generatedContent?: string;
}

export type AgentPhase =
  | 'idle'
  | 'clarifying'
  | 'planning'
  | 'executing'
  | 'completed'
  | 'stopped'
  | 'error';

export interface AgentPlan {
  summary: string;
  steps: AgentStep[];
}

export interface AgentLogEntry {
  id: string;
  level: 'info' | 'success' | 'warn' | 'error' | 'tool' | 'screenshot';
  text: string;
  time: Date;
}

export interface FileSnapshot {
  path: string;
  existed: boolean;
  previousContent: string;
}

/** An MCQ question the agent asks before planning */
export interface AgentQuestion {
  question: string;
  options: string[];
}

// ─── Conversational thread message types ─────────────────────────────────────

/** The kind of bubble shown in the conversation thread */
export type AgentMessageKind =
  | 'user'        // user's task / follow-up
  | 'thinking'    // "Planning…" / "Analyzing…" spinner bubble
  | 'plan'        // the plan summary + step list
  | 'file_op'     // a single file being written
  | 'tool_call'   // MCP tool call + result
  | 'screenshot'  // autonomous screenshot taken
  | 'clarify'     // MCQ question bubble
  | 'done'        // completion summary
  | 'error';      // error bubble

export interface AgentMessage {
  id: string;
  kind: AgentMessageKind;
  /** Wall-clock time */
  time: Date;

  // ── user ──────────────────────────────────────────────────────────────────
  text?: string;

  // ── thinking ──────────────────────────────────────────────────────────────
  thinkingLabel?: string;

  // ── plan ──────────────────────────────────────────────────────────────────
  planSummary?: string;
  steps?: AgentStep[];

  // ── file_op ───────────────────────────────────────────────────────────────
  filePath?: string;
  fileAction?: AgentStepAction;
  fileStatus?: AgentStepStatus;
  fileLines?: number;
  /** Live streaming text while generating */
  streaming?: string;

  // ── tool_call ─────────────────────────────────────────────────────────────
  toolName?: string;
  toolArgs?: Record<string, any>;
  toolResult?: string;

  // ── screenshot ────────────────────────────────────────────────────────────
  screenshotDataUrl?: string;

  // ── clarify ───────────────────────────────────────────────────────────────
  question?: AgentQuestion;
  /** Set once the user picks an option */
  chosenOption?: string;

  // ── done / error ──────────────────────────────────────────────────────────
  summary?: string;
}

export interface AgentRunOptions {
  providerId: import('./ai').AIProviderId;
  providers: Record<import('./ai').AIProviderId, import('./ai').AIProviderConfig>;
  task: string;
  files: import('../types/ide').FileItem[];
  attachments?: import('./ai').ChatAttachment[];
  activeFilePath?: string;
  maxSteps?: number;
  signal?: AbortSignal;
  mcpServers?: import('./mcp').MCPServerConfig[];
  /** Cave Man mode: minimize token consumption (terse outputs). */
  caveman?: boolean;

  // ── original callbacks (kept for internal plumbing) ───────────────────────
  onPhase?: (phase: AgentPhase) => void;
  onLog?: (level: AgentLogEntry['level'], text: string) => void;
  onUsage?: (usage: import('./ai').TokenUsage) => void;
  onPlan?: (plan: AgentPlan) => void;
  onApplyStep?: (step: AgentStep, content: string) => void;
  onStepUpdate?: (stepId: string, patch: Partial<AgentStep>) => void;
  onStepChunk?: (stepId: string, fullTextSoFar: string) => void;

  // ── conversational thread callbacks ───────────────────────────────────────
  /** Push a new bubble or replace an existing one (by id) */
  onMessage?: (msg: AgentMessage) => void;

  /** MCQ clarification — resolves with the user's chosen option */
  onQuestion?: (q: AgentQuestion) => Promise<string>;

  /** Autonomous screenshot request */
  onRequestScreenshot?: () => Promise<import('./ai').ChatAttachment | null>;
}
