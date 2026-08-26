import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Send as SendIcon, LoaderCircle, User, Sparkles, Copy, Check, RefreshCw, Zap, MoreHorizontal, Paperclip, Trash2, RotateCcw, ArrowDown } from 'lucide-react';
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import { AIProviderConfig, AIProviderId, ChatAttachment, ChatMessage } from '../../types/ai';
<<<<<<< HEAD
import { MCPServerConfig } from '../../types/mcp';
import { attachmentsFromFiles } from '../../services/media/mediaService';
import { AiService, AVAILABLE_MODELS } from '../../services/ai/aiService';
import { McpService } from '../../services/mcp/mcpService';
=======
import { attachmentsFromFiles } from '../../services/media/mediaService';
import { AiService, AVAILABLE_MODELS } from '../../services/ai/aiService';
>>>>>>> 1c1b5cce86c23c348ba4ac9db74ef86d235e944e
import { usePlatform } from '../../context/PlatformContext';
import { useAuth } from '../../context/AuthContext';
import { FirebaseHistoryService, HistorySession } from '../../services/firebaseHistoryService';
import { ModelSwitcher } from '../navigation/ModelSwitcher';
import { GlowButton } from '../ui/GlowButton';
import { FadeHeading } from '../ui/FadeHeading';

interface ChatPanelProps {
  providers: Record<AIProviderId, AIProviderConfig>;
  selectedProvider: AIProviderId;
  onSelectProvider: (providerId: AIProviderId) => void;
  onSelectModel: (providerId: AIProviderId, model: string) => void;
  onOpenSettings: () => void;
  caveman?: boolean;
  reopenSession?: { session: HistorySession<ChatEntry[]>; nonce: number } | null;
<<<<<<< HEAD
  mcpServers?: MCPServerConfig[];
=======
>>>>>>> 1c1b5cce86c23c348ba4ac9db74ef86d235e944e
}

interface ChatEntry {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  time: Date;
  attachments?: ChatAttachment[];
}

const uid = () => Math.random().toString(36).slice(2, 10);

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function renderMarkdown(text: string): string {
  try {
    const raw = marked.parse(text, { async: false, breaks: true }) as string;
    const html = DOMPurify.sanitize(raw, { USE_PROFILES: { html: true } });
    const container = document.createElement('div');
    container.innerHTML = html;
    container.querySelectorAll('pre').forEach((pre) => {
      if (pre.parentElement?.classList.contains('code-block')) return;
      const code = pre.querySelector('code');
      const lang = code?.className.match(/language-([\w+-]+)/)?.[1] || 'code';
      const wrapper = document.createElement('div');
      wrapper.className = 'code-block';
      const bar = document.createElement('div');
      bar.className = 'code-block__bar';
      const label = document.createElement('span');
      label.textContent = lang;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'code-copy-btn';
      btn.textContent = 'Copy';
      bar.append(label, btn);
      pre.replaceWith(wrapper);
      wrapper.append(bar, pre);
    });
    return container.innerHTML;
  } catch {
    return DOMPurify.sanitize(text);
  }
}

const PROMPT_SUGGESTIONS = [
  { text: 'Generate an email to reply to a job offer', label: 'Generate' },
  { text: 'Create a to-do list schedule for a project task', label: 'Schedule Task' },
  { text: 'How does AI work in a technical capacity', label: 'Personal Project' },
];

type Tone = 'balanced' | 'creative' | 'precise';
const TONE_PREFIX: Record<Tone, string> = {
  balanced: '',
  creative: '[Respond in a creative, expressive style with vivid language.] ',
  precise: '[Respond with precise, technical accuracy. Be concise and factual.] ',
};

export const ChatPanel: React.FC<ChatPanelProps> = ({
  providers,
  selectedProvider,
  onSelectProvider,
  onSelectModel,
  onOpenSettings,
  caveman = false,
  reopenSession,
<<<<<<< HEAD
  mcpServers = [],
=======
>>>>>>> 1c1b5cce86c23c348ba4ac9db74ef86d235e944e
}) => {
  const [entries, setEntries] = useState<ChatEntry[]>([]);
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState(() => uid());
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const streamingRef = useRef<ChatEntry | null>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const { user } = useAuth();

  // Composer feature states
  const [thinkBigger, setThinkBigger] = useState(false);
  const [tone, setTone] = useState<Tone>('balanced');
  const [moreOpen, setMoreOpen] = useState(false);
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [entries]);

  useEffect(() => {
    if (entries.length === 0) return;
    FirebaseHistoryService.save<ChatEntry[]>('chat', {
      id: sessionId,
      title: FirebaseHistoryService.titleFrom(entries.find(e => e.role === 'user')?.content || ''),
      updatedAt: Date.now(),
      data: entries,
    });
  }, [entries, sessionId]);

  useEffect(() => {
    if (entries.length > 0) return;
    FirebaseHistoryService.list<ChatEntry[]>('chat').then((recent) => {
      if (recent.length > 0 && recent[0].data.length > 0) {
        setSessionId(recent[0].id);
        setEntries(recent[0].data);
      }
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (reopenSession?.session) {
      setSessionId(reopenSession.session.id);
      setEntries(reopenSession.session.data);
    }
  }, [reopenSession?.nonce]);

  // Close More menu on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const startNewSession = useCallback(() => {
    if (isStreaming) return;
    setSessionId(uid());
    setEntries([]);
    setMoreOpen(false);
  }, [isStreaming]);

  const clearConversation = useCallback(() => {
    if (isStreaming) return;
    setEntries([]);
    setMoreOpen(false);
  }, [isStreaming]);

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files?.length) return;
    try {
      const newAttachments = await attachmentsFromFiles(e.target.files);
      setAttachments(prev => [...prev, ...newAttachments].slice(0, 4));
    } finally {
      e.target.value = '';
    }
  };

  const handleSend = useCallback(async (text?: string) => {
    const raw = (text || input).trim();
    if (!raw || isStreaming) return;

    // Build the final message with Think Bigger and Tone prefixes
    let message = raw;
    if (thinkBigger) {
      message = `Think step-by-step and give a thorough, well-reasoned response. ${message}`;
    }
    if (tone !== 'balanced') {
      message = TONE_PREFIX[tone] + message;
    }

    const currentAttachments = attachments;
    setAttachments([]);

    const userEntry: ChatEntry = { id: uid(), role: 'user', content: raw, time: new Date(), attachments: currentAttachments.length > 0 ? currentAttachments : undefined };
    const assistantEntry: ChatEntry = { id: uid(), role: 'assistant', content: '', time: new Date() };
    streamingRef.current = assistantEntry;

    const history: ChatMessage[] = [...entries, { ...userEntry, content: message }].map(e => ({
      id: e.id,
      role: e.role,
      content: e.content,
      timestamp: e.time,
      attachments: e.attachments,
    }));

    setEntries(prev => [...prev, userEntry, assistantEntry]);
    setInput('');
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
    setIsStreaming(true);

    try {
<<<<<<< HEAD
      const mcpPrompt = McpService.compileMcpPrompt(mcpServers);
      await AiService.streamChat(selectedProvider, providers, history, undefined, undefined, mcpPrompt, {
=======
      await AiService.streamChat(selectedProvider, providers, history, undefined, undefined, undefined, {
>>>>>>> 1c1b5cce86c23c348ba4ac9db74ef86d235e944e
        onChunk: (chunk) => {
          setEntries(prev => prev.map(e =>
            e.id === assistantEntry.id ? { ...e, content: e.content + chunk } : e
          ));
        },
        onDone: () => setIsStreaming(false),
        onError: (err) => {
          setEntries(prev => prev.map(e =>
            e.id === assistantEntry.id
              ? { ...e, content: e.content || `⚠️ ${err.message}` }
              : e
          ));
          setIsStreaming(false);
        },
      }, undefined, { caveman });
    } catch (err: any) {
      setEntries(prev => prev.map(e =>
        e.id === assistantEntry.id
          ? { ...e, content: e.content || `⚠️ ${err?.message || 'Request failed'}` }
          : e
      ));
      setIsStreaming(false);
    } finally {
      streamingRef.current = null;
    }
<<<<<<< HEAD
  }, [input, isStreaming, entries, providers, selectedProvider, thinkBigger, tone, caveman, mcpServers]);
=======
  }, [input, isStreaming, entries, providers, selectedProvider, thinkBigger, tone, caveman]);
>>>>>>> 1c1b5cce86c23c348ba4ac9db74ef86d235e944e

  const handleCopy = async (entry: ChatEntry) => {
    try {
      await navigator.clipboard.writeText(entry.content);
      setCopiedId(entry.id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch { /* clipboard unavailable */ }
  };

  const handleMarkdownClick = useCallback(async (e: React.MouseEvent) => {
    const btn = (e.target as HTMLElement).closest?.('.code-copy-btn') as HTMLElement | null;
    if (!btn) return;
    const code = btn.closest('.code-block')?.querySelector('pre code')?.textContent ?? '';
    try {
      await navigator.clipboard.writeText(code);
      btn.textContent = 'Copied ✓';
      setTimeout(() => { btn.textContent = 'Copy'; }, 1500);
    } catch { /* clipboard unavailable */ }
  }, []);

  const config = providers[selectedProvider];
  const { managedModels } = usePlatform();
  const modelLabel = (() => {
    const id = config?.selectedModel;
    if (!id) return 'Model';
    const platform = managedModels.find(m => m.id === id);
    if (platform) return platform.name;
    const builtin = AVAILABLE_MODELS.find(m => m.id === id);
    if (builtin) return builtin.name;
    return id.split('/').pop()?.replace(/[-_]+/g, ' ') || 'Model';
  })();
  const hasKey = selectedProvider === 'ollama' || !!config?.apiKey?.trim();
  const hasMessages = entries.length > 0;

  return (
    <div className="h-full flex flex-col relative overflow-hidden">
      {/* ── Main Scrollable Area ── */}
      <div className="flex-1 overflow-y-auto min-h-0 panel-scroll">
        {!hasMessages ? (
          <div className="h-full flex flex-col items-center justify-center px-6 pb-8">
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-[#ef233c]/[0.04] rounded-full blur-[120px] pointer-events-none" />
            <div className="relative z-10 max-w-2xl w-full text-center animate-fade-up">
              <div className="mb-8">
                <FadeHeading
                  line1={`${getGreeting()}, ${user?.username || 'there'}`}
                  line2="What would you like to know?"
                  highlight="know"
                  delay={100}
                />
              </div>
              <p className="text-[13px] text-zinc-600 mb-8" style={{ opacity: 1, transition: 'opacity 0.6s ease 0.8s' }}>
                Use one of the most common prompts below or use your own to begin
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
                {PROMPT_SUGGESTIONS.map((prompt, i) => (
                  <button
                    key={i}
                    onClick={() => handleSend(prompt.text)}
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
                <GlowButton label="Start Creating" size="md" onClick={() => handleSend('Help me get started')} />
                <button className="inline-flex items-center gap-1.5 text-[12px] text-zinc-600 hover:text-zinc-400 transition-colors">
                  <RefreshCw className="w-3 h-3" />
                  Refresh Prompt
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="px-5 pt-4 pb-4 flex flex-col gap-3 max-w-2xl mx-auto w-full">
            {entries.map((entry) => (
              <div key={entry.id} className={`flex gap-2.5 ${entry.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                {entry.role === 'assistant' && (
                  <div className="w-7 h-7 rounded-lg bg-[#ef233c]/15 text-[#ef233c] flex items-center justify-center shrink-0 mt-0.5 border border-[#ef233c]/20">
                    <Sparkles className="w-3.5 h-3.5" />
                  </div>
                )}
                <div className={`group relative max-w-[85%] rounded-2xl px-4 py-3 text-[13.5px] leading-relaxed ${
                  entry.role === 'user'
                    ? 'bg-white/[0.08] border border-white/[0.1] text-white rounded-br-md'
                    : 'bg-transparent text-zinc-400 rounded-bl-md'
                }`}>
                  {entry.role === 'assistant' ? (
                    <div className="chat-markdown" onClick={handleMarkdownClick} dangerouslySetInnerHTML={{ __html: renderMarkdown(entry.content || '…') }} />
                  ) : (
                    <span className="whitespace-pre-wrap break-words">{entry.content}</span>
                  )}
                  {entry.role === 'assistant' && entry.content && (
                    <button onClick={() => handleCopy(entry)} aria-label="Copy message"
                      className="absolute -top-2 -right-2 opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded-md bg-[#141414] border border-white/[0.08] text-zinc-600 hover:text-white">
                      {copiedId === entry.id ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    </button>
                  )}
                </div>
              </div>
            ))}
            {isStreaming && (
              <div
                className="relative flex items-center gap-3 mx-2 px-4 py-3 rounded-xl overflow-hidden"
                style={{
                  background: 'linear-gradient(135deg, rgba(239,35,60,0.06) 0%, rgba(239,35,60,0.02) 100%)',
                  border: '1px solid rgba(239,35,60,0.12)',
                  animation: 'chatThinkingFadeIn 0.4s cubic-bezier(0.2, 0.8, 0.2, 1)',
                }}
              >
                {/* Animated left accent bar */}
                <div
                  className="absolute left-0 top-0 bottom-0 w-[2px]"
                  style={{
                    background: 'linear-gradient(180deg, transparent 0%, #ef233c 50%, transparent 100%)',
                    animation: 'chatThinkingPulse 2s ease-in-out infinite',
                  }}
                />
                {/* Spinning icon */}
                <div className="relative shrink-0">
                  <LoaderCircle className="w-4 h-4 text-ember animate-spin" />
                  <div className="absolute inset-0 w-4 h-4 bg-ember/20 rounded-full blur-md animate-pulse" />
                </div>
                {/* Label text */}
                <span className="text-[12px] text-moon font-medium tracking-wide">
                  thinking…
                </span>
                {/* Animated shimmer dots */}
                <div className="flex items-center gap-1 ml-auto">
                  {[0, 1, 2].map(i => (
                    <div
                      key={i}
                      className="w-1 h-1 rounded-full bg-ember/60"
                      style={{ animation: `chatThinkingDot 1.4s ease-in-out ${i * 0.2}s infinite` }}
                    />
                  ))}
                </div>
                <style>{`
                  @keyframes chatThinkingFadeIn { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: translateY(0); } }
                  @keyframes chatThinkingPulse { 0%, 100% { opacity: 0.4; } 50% { opacity: 1; } }
                  @keyframes chatThinkingDot { 0%, 80%, 100% { opacity: 0.3; transform: scale(0.8); } 40% { opacity: 1; transform: scale(1.2); } }
                `}</style>
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {/* ══ Floating Composer ══ */}
      <div className={`shrink-0 ${hasMessages ? 'px-5 pb-5 pt-2' : 'px-5 pb-5'} max-w-2xl mx-auto w-full`}>
        <div className="obs-composer relative" aria-busy={isStreaming}>
          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            disabled={isStreaming}
            aria-label="Ask AI Anything"
            onChange={e => {
              setInput(e.target.value);
              e.target.style.height = 'auto';
              e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`;
            }}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
            }}
            onPaste={e => {
              const imgs = Array.from(e.clipboardData.items)
                .filter(i => i.kind === 'file' && i.type.startsWith('image/'))
                .map(i => i.getAsFile())
                .filter((f): f is File => !!f);
              if (imgs.length) { e.preventDefault(); attachmentsFromFiles(imgs).then(newAtts => setAttachments(prev => [...prev, ...newAtts].slice(0, 4))); }
            }}
            placeholder="Ask AI Anything..."
            className="obs-composer__textarea !pr-24"
          />

          {/* Attachment thumbnails */}
          {attachments.length > 0 && (
            <div className="flex flex-wrap gap-2 px-3 pb-2">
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

          <div className="flex items-center px-3 pb-3 pt-1 gap-1.5">
            {/* Paperclip — file attachment */}
            <button
              className="interactive p-2 rounded-lg text-zinc-600 hover:text-zinc-400 hover:bg-white/[0.05] transition-colors"
              title="Attach image"
              onClick={() => fileInputRef.current?.click()}
            >
              <Paperclip className="w-4 h-4" />
            </button>

            {/* Think Bigger — toggleable */}
            <button
              onClick={() => setThinkBigger(v => !v)}
              className={`interactive flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-all border ${
                thinkBigger
                  ? 'text-[#ef233c] bg-[#ef233c]/10 border-[#ef233c]/30 shadow-sm shadow-[#ef233c]/10'
                  : 'text-zinc-600 hover:text-zinc-400 hover:bg-white/[0.05] border-white/[0.06]'
              }`}
              title="When ON, the AI thinks step-by-step for more thorough answers"
            >
              <Zap className="w-3 h-3" />
              <span>Think Bigger</span>
            </button>

            {/* More — popover menu */}
            <div className="relative" ref={moreMenuRef}>
              <button
                onClick={() => setMoreOpen(v => !v)}
                className={`interactive flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-all border ${
                  moreOpen
                    ? 'text-white bg-white/[0.08] border-white/[0.12]'
                    : 'text-zinc-600 hover:text-zinc-400 hover:bg-white/[0.05] border-white/[0.06]'
                }`}
              >
                <MoreHorizontal className="w-3 h-3" />
                <span>More</span>
              </button>

              {moreOpen && (
                <div className="absolute bottom-full left-0 mb-2 w-56 titanium-popover p-2 z-50 animate-popover">
                  {/* Tone selector */}
                  <div className="px-2 py-1.5">
                    <span className="text-[9px] font-mono uppercase tracking-wider text-zinc-500">Response Tone</span>
                  </div>
                  {(['creative', 'balanced', 'precise'] as Tone[]).map(t => (
                    <button
                      key={t}
                      onClick={() => { setTone(t); setMoreOpen(false); }}
                      className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-[12px] transition-colors text-left ${
                        tone === t ? 'text-[#ef233c] bg-[#ef233c]/10' : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${tone === t ? 'bg-[#ef233c]' : 'bg-zinc-700'}`} />
                      <span className="capitalize">{t}</span>
                      {tone === t && <span className="ml-auto text-[9px] font-mono text-[#ef233c]/60">active</span>}
                    </button>
                  ))}

                  <div className="border-t border-white/[0.06] my-1" />

                  {/* New Chat */}
                  <button
                    onClick={startNewSession}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-[12px] text-zinc-400 hover:text-white hover:bg-white/[0.05] transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>New Chat</span>
                  </button>

                  {/* Clear Conversation */}
                  <button
                    onClick={clearConversation}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-[12px] text-zinc-400 hover:text-[#ef233c] hover:bg-[#ef233c]/10 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear Conversation</span>
                  </button>
                </div>
              )}
            </div>

            <div className="flex-1" />

            <ModelSwitcher
              providers={providers}
              selectedProvider={selectedProvider}
              onSelectProvider={onSelectProvider}
              onSelectModel={onSelectModel}
              onOpenSettings={onOpenSettings}
              direction="up"
            />

            {isStreaming ? (
              <button onClick={() => setIsStreaming(false)} aria-label="Stop"
                className="interactive flex items-center justify-center w-9 h-9 rounded-lg border border-[#ef233c]/30 bg-[#ef233c]/10 text-[#ef233c] hover:bg-[#ef233c]/20 transition-colors">
                <span className="w-3 h-3 bg-current rounded-[3px]" />
              </button>
            ) : (
              <button onClick={() => handleSend()} disabled={!input.trim()} aria-label="Send message"
                className="interactive flex items-center justify-center w-9 h-9 rounded-lg bg-[#ef233c] text-white hover:bg-[#d91c33] disabled:opacity-30 disabled:cursor-not-allowed transition-all shadow-lg shadow-[#ef233c]/20">
                <SendIcon size={16} strokeWidth={2.25} />
              </button>
            )}
          </div>

          {/* Active modifiers indicator */}
          {(thinkBigger || tone !== 'balanced') && hasMessages && (
            <div className="flex items-center gap-2 px-4 pb-2">
              {thinkBigger && (
                <span className="inline-flex items-center gap-1 text-[9px] font-mono text-[#ef233c] bg-[#ef233c]/10 px-2 py-0.5 rounded-full border border-[#ef233c]/20">
                  <Zap className="w-2.5 h-2.5" /> deep thinking
                </span>
              )}
              {tone !== 'balanced' && (
                <span className="inline-flex items-center gap-1 text-[9px] font-mono text-zinc-500 bg-white/[0.04] px-2 py-0.5 rounded-full border border-white/[0.06]">
                  {tone}
                </span>
              )}
            </div>
          )}
        </div>

        <p className="text-center text-[10px] text-zinc-700 mt-2">
          ZeyAD may display inaccurate info, so please double check the response.{' '}
          <span className="text-zinc-500 underline cursor-pointer hover:text-zinc-400">Your Privacy</span>
          {' & '}
          <span className="text-zinc-500 underline cursor-pointer hover:text-zinc-400">ZeyAD AI</span>
        </p>
      </div>

      {/* Hidden file input */}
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
