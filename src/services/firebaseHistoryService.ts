/**
 * Firebase Firestore-backed session history for the Chat and Agent panels.
 *
 * Each authenticated user's sessions live under:
 *   users/{uid}/chatSessions/{sessionId}
 *
 * The interface mirrors HistoryService so callers only need to swap the import.
 * Firestore's built-in offline persistence provides caching; localStorage is
 * no longer the primary store.
 */

import {
  collection,
  doc,
  getDocs,
  setDoc,
  deleteDoc,
  query,
  orderBy,
  limit as fsLimit,
} from 'firebase/firestore';
import { getFirestoreDb, getFirebaseAuth } from './firebase/firebase';

export interface HistorySession<T> {
  id: string;
  title: string;
  updatedAt: number;
  data: T;
}

/** Internal document shape stored in Firestore. */
interface SessionDoc<T> {
  id: string;
  title: string;
  updatedAt: number;
  kind: 'chat' | 'agent';
  data: T;
}

const MAX_SESSIONS = 80;

function currentUid(): string | null {
  try {
    return getFirebaseAuth().currentUser?.uid ?? null;
  } catch {
    return null;
  }
}

function sessionsCollection(uid: string) {
  return collection(getFirestoreDb(), 'users', uid, 'chatSessions');
}

function sessionDoc(uid: string, sessionId: string) {
  return doc(getFirestoreDb(), 'users', uid, 'chatSessions', sessionId);
}

export const FirebaseHistoryService = {
  /**
   * List sessions for a given kind ('chat' | 'agent'), newest first.
   * Returns an empty array if the user is not authenticated.
   */
  async list<T>(kind: 'chat' | 'agent'): Promise<HistorySession<T>[]> {
    const uid = currentUid();
    if (!uid) return [];

    try {
      const q = query(
        sessionsCollection(uid),
        orderBy('updatedAt', 'desc'),
        fsLimit(MAX_SESSIONS),
      );
      const snap = await getDocs(q);
      const sessions: HistorySession<T>[] = [];
      snap.forEach((d) => {
        const doc = d.data() as SessionDoc<T>;
        if (doc.kind === kind) {
          sessions.push({ id: doc.id, title: doc.title, updatedAt: doc.updatedAt, data: doc.data });
        }
      });
      return sessions;
    } catch {
      return [];
    }
  },

  /** Save (upsert) a session. Creates or overwrites the document. */
  async save<T>(kind: 'chat' | 'agent', session: HistorySession<T>): Promise<void> {
    const uid = currentUid();
    if (!uid) return;

    try {
      const docData: SessionDoc<T> = {
        id: session.id,
        title: session.title,
        updatedAt: session.updatedAt,
        kind,
        data: session.data,
      };
      await setDoc(sessionDoc(uid, session.id), docData);
    } catch { /* best-effort */ }
  },

  /** Delete a session by id. */
  async remove(kind: 'chat' | 'agent', id: string): Promise<void> {
    const uid = currentUid();
    if (!uid) return;

    try {
      await deleteDoc(sessionDoc(uid, id));
    } catch { /* ignore */ }
  },

  titleFrom(text: string): string {
    const clean = text.replace(/\s+/g, ' ').trim();
    return clean.length > 42 ? clean.slice(0, 42) + '…' : clean || 'Untitled session';
  },
};
