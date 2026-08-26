import React, { useState, useCallback, useEffect } from 'react';
import { History as HistoryIcon, MessageSquare, Workflow, Trash2, ChevronDown, ChevronRight, FolderOpen } from 'lucide-react';
import { FirebaseHistoryService, HistorySession } from '../../services/firebaseHistoryService';
import { PanelMast } from '../layout/PanelMast';

type HistoryKind = 'chat' | 'agent';

interface ChatEntryLite {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

interface AgentMessageLite {
  id: string;
  kind: string;
  text?: string;
  planSummary?: string;
  summary?: string;
  filePath?: string;
  fileAction?: string;
  toolName?: string;
  question?: { question: string };
  chosenOption?: string;
}

interface AgentData {
  messages?: AgentMessageLite[];
  steps?: { id: string; filePath: string; action: string; status: string }[];
}

interface UnifiedSession {
  kind: HistoryKind;
  session: HistorySession<ChatEntryLite[] | AgentData>;
}

const KIND_LABEL: Record<HistoryKind, string> = { chat: 'Chat', agent: 'Agent' };

function timeAgo(ts: number): string {
  const mins = Math.floor((Date.now() - ts) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function AgentLine({ msg }: { msg: AgentMessageLite }) {
  switch (msg.kind) {
    case 'user': return <p className="text-ink">{msg.text}</p>;
    case 'plan': return <p className="text-flare">Plan: {msg.planSummary}</p>;
    case 'file_op': return <p className="text-moon">[{(msg.fileAction || 'edit').toUpperCase()}] {msg.filePath}</p>;
    case 'tool_call': return <p className="text-spectrum">Tool: {msg.toolName}</p>;
    case 'done': return <p className="text-aurora">{msg.summary || 'Done'}</p>;
    case 'error': return <p className="text-ember">{msg.text}</p>;
    case 'clarify': return <p className="text-spectrum">Q: {msg.question?.question} → {msg.chosenOption || '…'}</p>;
    default: return null;
  }
}

interface HistoryPanelProps {
  onReopen: (panel: HistoryKind, session: HistorySession<ChatEntryLite[] | AgentData>) => void;
}

export const HistoryPanel: React.FC<HistoryPanelProps> = ({ onReopen }) => {
  const [filter, setFilter] = useState<'all' | HistoryKind>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  const [allSessions, setAllSessions] = useState<UnifiedSession[]>([]);

  const loadAll = useCallback(async () => {
    const chat = (await FirebaseHistoryService.list<ChatEntryLite[]>('chat')).map(s => ({ kind: 'chat' as const, session: s }));
    const agent = (await FirebaseHistoryService.list<AgentData>('agent')).map(s => ({ kind: 'agent' as const, session: s }));
    setAllSessions([...chat, ...agent].sort((a, b) => b.session.updatedAt - a.session.updatedAt));
  }, []);

  useEffect(() => { loadAll(); }, [loadAll, reload]);

  const sessions = allSessions.filter(s => filter === 'all' || s.kind === filter);

  const handleDelete = (kind: HistoryKind, id: string) => {
    FirebaseHistoryService.remove(kind, id);
    setReload(v => v + 1);
    if (expandedId === id) setExpandedId(null);
  };

  return (
    <div className="h-full flex flex-col text-ink select-none overflow-hidden">
      <PanelMast
        eyebrow="Observatory · history"
        title="Chat & Agent History"
        accent="spectrum"
      />

      {/* Filter pills */}
      <div className="shrink-0 px-5 pt-3 flex items-center gap-1.5">
        {(['all', 'chat', 'agent'] as const).map(f => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-3 py-1 rounded-full font-mono text-[10px] uppercase tracking-wider border transition-colors ${
              filter === f
                ? 'bg-indigo-600/25 border-indigo-500/40 text-ink'
                : 'border-line text-faint hover:text-moon hover:bg-white/5'
            }`}
          >
            {f === 'all' ? 'All' : KIND_LABEL[f]}
          </button>
        ))}
        <span className="flex-1" />
        <span className="font-mono text-[10px] text-faint">{sessions.length} session{sessions.length !== 1 ? 's' : ''}</span>
      </div>

      {/* Session list */}
      <div className="flex-1 overflow-y-auto min-h-0 panel-scroll px-5 pt-3 pb-4">
        {sessions.length === 0 ? (
          <div className="h-full flex items-center justify-center">
            <div className="max-w-sm text-center boot boot-d3">
              <HistoryIcon className="w-8 h-8 text-faint/40 mx-auto mb-4" />
              <h2
                className="text-[clamp(1.4rem,3vw,1.9rem)] font-semibold text-ink mb-2 tracking-tight"
                style={{ fontFamily: '"Space Grotesk", "Inter", sans-serif' }}
              >
                Nothing here yet
              </h2>
              <p className="text-[13px] text-moon leading-relaxed">
                Your Normal Chat conversations and Agent runs are saved automatically.
                Come back anytime to revisit or continue them.
              </p>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2 max-w-3xl mx-auto w-full">
            {sessions.map(({ kind, session }) => {
              const data = session.data as ChatEntryLite[] | AgentData;
              const msgCount = kind === 'chat'
                ? (data as ChatEntryLite[]).length
                : ((data as AgentData).messages || []).length;
              const stepCount = kind === 'agent' ? ((data as AgentData).steps || []).length : 0;
              const expanded = expandedId === session.id;
              const KindIcon = kind === 'chat' ? MessageSquare : Workflow;

              return (
                <div
                  key={`${kind}_${session.id}`}
                  className="obs-card obs-card--interactive border border-line overflow-hidden"
                >
                  <div className="flex items-center gap-2.5 px-3.5 py-2.5">
                    <button
                      onClick={() => setExpandedId(expanded ? null : session.id)}
                      className="flex-1 min-w-0 flex items-center gap-2.5 text-left"
                    >
                      {expanded
                        ? <ChevronDown className="w-3.5 h-3.5 text-faint shrink-0" />
                        : <ChevronRight className="w-3.5 h-3.5 text-faint shrink-0" />}
                      <div className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                        kind === 'chat' ? 'bg-spectrum/15 text-spectrum' : 'bg-flare/15 text-flare'
                      }`}>
                        <KindIcon className="w-3 h-3" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[13px] text-ink truncate">{session.title}</p>
                        <p className="font-mono text-[9px] text-faint">
                          {KIND_LABEL[kind]} · {timeAgo(session.updatedAt)} · {msgCount} messages
                          {stepCount > 0 ? ` · ${stepCount} file ops` : ''}
                        </p>
                      </div>
                    </button>
                    <button
                      onClick={() => onReopen(kind, session)}
                      className="interactive flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-mono text-[10px] text-ion hover:bg-ion/10 border border-transparent hover:border-ion/30 transition-colors shrink-0"
                      title={`Reopen in ${KIND_LABEL[kind]}`}
                    >
                      <FolderOpen className="w-3 h-3" />
                      Reopen
                    </button>
                    <button
                      onClick={() => handleDelete(kind, session.id)}
                      aria-label="Delete session"
                      className="p-1.5 rounded-lg text-faint hover:text-ember hover:bg-ember/10 transition-colors shrink-0"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>

                  {/* Transcript preview */}
                  {expanded && (
                    <div className="border-t border-line px-3.5 py-3 flex flex-col gap-2 bg-void/30">
                      {kind === 'chat'
                        ? (data as ChatEntryLite[]).map(e => (
                            <div key={e.id} className="text-[12px] leading-relaxed">
                              <span className={`font-mono text-[9px] uppercase tracking-wider mr-2 ${e.role === 'user' ? 'text-ion' : 'text-flare'}`}>
                                {e.role === 'user' ? 'You' : 'AI'}
                              </span>
                              <span className="text-moon whitespace-pre-wrap break-words">
                                {e.content.length > 400 ? e.content.slice(0, 400) + '…' : e.content}
                              </span>
                            </div>
                          ))
                        : ((data as AgentData).messages || []).map(m => (
                            <div key={m.id} className="text-[12px] leading-relaxed">
                              <AgentLine msg={m} />
                            </div>
                          ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
