/**
 * Lightweight localStorage-backed session history for the Chat and Agent
 * panels. Sessions are listed newest-first and can be revisited anytime.
 */

export interface HistorySession<T> {
  id: string;
  title: string;
  updatedAt: number;
  data: T;
}

const PREFIX = 'zeyad_history_';

function storageKey(key: string): string {
  return PREFIX + key;
}

export const HistoryService = {
  list<T>(key: string): HistorySession<T>[] {
    try {
      const raw = localStorage.getItem(storageKey(key));
      const sessions = raw ? (JSON.parse(raw) as HistorySession<T>[]) : [];
      return sessions.sort((a, b) => b.updatedAt - a.updatedAt);
    } catch {
      return [];
    }
  },

  save<T>(key: string, session: HistorySession<T>): void {
    try {
      const sessions = HistoryService.list<T>(key).filter(s => s.id !== session.id);
      sessions.unshift(session);
      // Keep the 50 most recent sessions per panel.
      localStorage.setItem(storageKey(key), JSON.stringify(sessions.slice(0, 50)));
    } catch { /* storage full or unavailable */ }
  },

  remove(key: string, id: string): void {
    try {
      const sessions = HistoryService.list<unknown>(key).filter(s => s.id !== id);
      localStorage.setItem(storageKey(key), JSON.stringify(sessions));
    } catch { /* ignore */ }
  },

  titleFrom(text: string): string {
    const clean = text.replace(/\s+/g, ' ').trim();
    return clean.length > 42 ? clean.slice(0, 42) + '…' : clean || 'Untitled session';
  },
};
