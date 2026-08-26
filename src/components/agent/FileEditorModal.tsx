import React, { useState, useEffect } from 'react';
import { FilePen, Save, X as CloseIcon } from 'lucide-react';

interface FileEditorModalProps {
  path: string;
  initialContent: string;
  onSave: (path: string, content: string) => void;
  onClose: () => void;
}

export function FileEditorModal({ path, initialContent, onSave, onClose }: FileEditorModalProps) {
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

export function timeAgo(ts: number): string {
  const mins = Math.floor((Date.now() - ts) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}
