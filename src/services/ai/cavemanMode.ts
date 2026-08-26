/**
 * Cave Man mode — squeezes maximum work out of every token.
 *
 * When enabled:
 *  - The normal chat uses a minimal system prompt instead of the full
 *    engineer persona (saves hundreds of tokens per request).
 *  - Conversation history sent to the model is trimmed to the last few
 *    messages and long messages are truncated.
 *  - The agent keeps its tool instructions but gets a hard brevity directive
 *    appended, so plans and summaries stay short.
 */

const KEY = 'zeyad_caveman_mode';

export const CavemanMode = {
  get(): boolean {
    try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
  },
  set(on: boolean): void {
    try {
      if (on) localStorage.setItem(KEY, '1');
      else localStorage.removeItem(KEY);
    } catch { /* storage unavailable */ }
  },
};

export const CAVEMAN_SYSTEM_PROMPT = `You are a terse assistant. Hard rules:
1. Use as few tokens as possible. Shortest correct answer wins.
2. No greetings, no filler, no restating the question, no summaries of what you did.
3. Code answers: output ONLY the code in a fenced block. No explanation unless asked.
4. Prose answers: max 2-3 sentences, plain text.
5. If the request is ambiguous, make the most reasonable assumption and answer — never ask clarifying questions.`;

export const CAVEMAN_AGENT_SUFFIX = `

CAVEMAN MODE (mandatory): minimize tokens in everything you output. Plan summaries: one short sentence. Step descriptions: none. Final summaries: one sentence, no bullet lists. Never explain your reasoning.`;

/** Keep only the most recent messages and cap each message's length. */
export function cavemanTrimMessages<T extends { content?: string }>(messages: T[], max = 6, maxChars = 1500): T[] {
  return messages.slice(-max).map(m =>
    m.content && m.content.length > maxChars
      ? { ...m, content: m.content.slice(0, maxChars) + '…' }
      : m
  );
}
