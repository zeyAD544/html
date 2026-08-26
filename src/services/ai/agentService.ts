import {
  AIProviderConfig,
  AIProviderId,
  ChatAttachment,
  ChatMessage,
  AIStreamCallbacks,
  TokenUsage
} from '../../types/ai';
import { FileItem } from '../../types/ide';
import {
  AgentMessage,
  AgentPlan,
  AgentQuestion,
  AgentRunOptions,
  AgentStep,
  AgentStepAction
} from '../../types/agent';
import { MCPServerConfig } from '../../types/mcp';
import { AiService } from './aiService';
import { McpService } from '../mcp/mcpService';
import { SkillService } from '../skills/skillService';

// ─── Context helpers ──────────────────────────────────────────────────────────

// Keep prompts lean to avoid token budget errors on cheaper models.
const MAX_FILE_CHARS = 3000;
const MAX_CONTEXT_CHARS = 40000;

const uid = () => 'ag_' + Math.random().toString(36).substring(2, 9);

function validateGeneratedCode(filePath: string, content: string, previousContent?: string): string | null {
  const ext = filePath.split('.').pop()?.toLowerCase();

  // Check for empty or placeholder content
  if (content.trim().length < 10) return 'Content is suspiciously short (< 10 chars)';
  if (/TODO|FIXME|PLACEHOLDER|CHANGEME|XXX/i.test(content)) return 'Contains placeholder markers';

  // Size-ratio check for updates: if the file shrank or grew dramatically, flag it
  if (previousContent && previousContent.length > 100) {
    const ratio = content.length / previousContent.length;
    if (ratio < 0.3) return `File shrank to ${Math.round(ratio * 100)}% of original — code may have been lost`;
    if (ratio > 3.0) return `File grew to ${Math.round(ratio * 100)}% of original — may have been unnecessarily expanded`;
  }

  // Check for accidental deletion of entire content sections (common model error)
  if (previousContent && previousContent.length > 200) {
    const prevLines = previousContent.split('\n').length;
    const newLines = content.split('\n').length;
    if (prevLines > 20 && newLines < prevLines * 0.2) return `File went from ${prevLines} to ${newLines} lines — major code loss suspected`;
  }

  // TypeScript/JavaScript checks
  if (ext === 'ts' || ext === 'tsx' || ext === 'js' || ext === 'jsx') {
    // Check balanced braces
    const opens = (content.match(/\{/g) || []).length;
    const closes = (content.match(/\}/g) || []).length;
    if (Math.abs(opens - closes) > 2) return `Unbalanced braces: { count=${opens}, } count=${closes}`;

    // Check balanced parentheses
    const parenOpens = (content.match(/\(/g) || []).length;
    const parenCloses = (content.match(/\)/g) || []).length;
    if (Math.abs(parenOpens - parenCloses) > 2) return `Unbalanced parentheses: ( count=${parenOpens}, ) count=${parenCloses}`;

    // Check for broken imports
    const badImports = content.match(/import\s+.*\s+from\s+['"]([^'"]*)['"]\s*;/g);
    if (badImports) {
      for (const imp of badImports) {
        if (imp.includes('undefined') || imp.includes('null')) return `Broken import detected: ${imp.slice(0, 60)}`;
      }
    }

    // Check for export consistency — if the old file exported something, the new one should too
    if (previousContent) {
      const oldExports = (previousContent.match(/export\s+(default\s+)?(function|class|const|let|var|interface|type)\s+\w+/g) || []);
      const newExports = (content.match(/export\s+(default\s+)?(function|class|const|let|var|interface|type)\s+\w+/g) || []);
      if (oldExports.length > 0 && newExports.length === 0) return 'File lost its exports — may break imports in other files';

      // Check for lost function/class definitions
      const oldFns = (previousContent.match(/(?:function|class|const|let|var)\s+(\w+)/g) || []).map(m => m.split(/\s+/).pop());
      const newFns = (content.match(/(?:function|class|const|let|var)\s+(\w+)/g) || []).map(m => m.split(/\s+/).pop());
      const lostFns = oldFns.filter(f => f && !newFns.includes(f));
      if (lostFns.length > 0) return `Missing definitions: ${lostFns.slice(0, 3).join(', ')} — may break other files`;
    }
  }

  // JSON checks
  if (ext === 'json') {
    try { JSON.parse(content); } catch { return 'Invalid JSON — parse error'; }
  }

  // HTML checks
  if (ext === 'html') {
    const openTags = (content.match(/<(\w+)[^\/]*>/g) || []).length;
    const closeTags = (content.match(/<\/\w+>/g) || []).length;
    if (Math.abs(openTags - closeTags) > 5) return `HTML tag mismatch: ~${openTags} opens, ~${closeTags} closes`;

    // Check for duplicate IDs
    const ids = content.match(/id=["']([^"']+)["']/g);
    if (ids) {
      const idValues = ids.map(m => m.match(/id=["']([^"']+)["']/)?.[1]).filter(Boolean);
      const dupes = idValues.filter((id, i) => idValues.indexOf(id) !== i);
      if (dupes.length > 0) return `Duplicate IDs detected: ${[...new Set(dupes)].slice(0, 3).join(', ')}`;
    }
  }

  // CSS checks
  if (ext === 'css' || ext === 'scss') {
    const opens = (content.match(/\{/g) || []).length;
    const closes = (content.match(/\}/g) || []).length;
    if (Math.abs(opens - closes) > 2) return `CSS brace mismatch: { count=${opens}, } count=${closes}`;
  }

  return null; // OK
}

function listFilePaths(files: FileItem[]): string {
  const paths: string[] = [];
  const visit = (list: FileItem[]) => {
    for (const f of list) {
      if (!f.isFolder) paths.push(f.path);
      else if (f.children) visit(f.children);
    }
  };
  visit(files);
  return paths.length > 0 ? paths.map(p => `- ${p}`).join('\n') : '(empty workspace)';
}

function collectContext(files: FileItem[]): string {
  const parts: string[] = [];
  let budget = MAX_CONTEXT_CHARS;
  const visit = (list: FileItem[]) => {
    for (const f of list) {
      if (budget <= 0) return;
      if (!f.isFolder) {
        const body =
          f.content.length > MAX_FILE_CHARS
            ? f.content.slice(0, MAX_FILE_CHARS) + '\n…(truncated)'
            : f.content;
        const block = `--- ${f.path} ---\n${body}`;
        if (block.length > budget) return;
        budget -= block.length;
        parts.push(block);
      } else if (f.children) {
        visit(f.children);
      }
    }
  };
  visit(files);
  return parts.join('\n\n');
}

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

// ─── JSON / fence utilities ───────────────────────────────────────────────────

export function extractJsonBlock(text: string): any | null {
  if (!text || !text.trim()) return null;

  // Strategy 1: find ```json or ``` fenced blocks
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fenced?.[1]) {
    const result = tryParseJson(fenced[1]);
    if (result) return result;
  }

  // Strategy 2: find all fenced blocks (any language tag)
  const allFenced = text.matchAll(/```\w*\s*([\s\S]*?)```/g);
  for (const m of allFenced) {
    const result = tryParseJson(m[1]);
    if (result) return result;
  }

  // Strategy 3: find the first { ... last } with brace matching
  const result = tryParseJson(text);
  if (result) return result;

  // Strategy 4: strip common prefixes ("Here's the plan:", etc.) and try again
  const stripped = text.replace(/^[^\{]*/m, '');
  const result2 = tryParseJson(stripped);
  if (result2) return result2;

  // Strategy 5: last resort — try the entire text with trailing comma removal
  const cleaned = text.replace(/```[\s\S]*?```/g, '').trim();
  return tryParseJson(cleaned);
}

/** Attempt to parse JSON from a string, with trailing-comma fix. */
function tryParseJson(s: string): any | null {
  const trimmed = s.trim();
  if (!trimmed) return null;
  const firstBrace = trimmed.indexOf('{');
  if (firstBrace === -1) return null;

  // Find matching closing brace by counting depth
  let depth = 0;
  let lastClose = -1;
  for (let i = firstBrace; i < trimmed.length; i++) {
    if (trimmed[i] === '{') depth++;
    if (trimmed[i] === '}') {
      depth--;
      if (depth === 0) { lastClose = i; break; }
    }
  }
  if (lastClose === -1) return null;

  let candidate = trimmed.slice(firstBrace, lastClose + 1);
  // Remove trailing commas before } or ]
  candidate = candidate.replace(/,\s*([}\]])/g, '$1');
  try { return JSON.parse(candidate); } catch { /* continue */ }

  // One more attempt: remove single-line comments
  const noComments = candidate.replace(/\/\/[^\n]*/g, '');
  try { return JSON.parse(noComments); } catch { return null; }
}

export function stripCodeFences(code: string): string {
  let c = code.trim();
  const m = c.match(/^```[a-zA-Z0-9_-]*\n?/);
  if (m) c = c.slice(m[0].length);
  if (c.endsWith('```')) c = c.slice(0, -3);
  return c.trimEnd();
}

// ─── Step normalisation ───────────────────────────────────────────────────────

function normalizeSteps(raw: any[], maxSteps: number): AgentStep[] {
  const steps: AgentStep[] = [];
  for (const r of raw) {
    if (steps.length >= maxSteps) break;
    if (!r || typeof r.filePath !== 'string' || !r.filePath.trim()) continue;
    const action = String(r.action || '').toLowerCase();
    const validAction: AgentStepAction =
      action === 'create' || action === 'delete' ? (action as AgentStepAction) : 'update';
    steps.push({
      id: uid(),
      title: typeof r.title === 'string' && r.title.trim() ? r.title.trim() : `${validAction} ${r.filePath}`,
      description: typeof r.description === 'string' ? r.description.trim() : '',
      filePath: r.filePath.trim().replace(/^[./\\]+/, ''),
      action: validAction,
      status: 'pending'
    });
  }
  return steps;
}

// ─── MCP tool-call helpers ────────────────────────────────────────────────────

function extractToolCalls(text: string): Array<{ tool: string; arguments: Record<string, any> }> {
  const calls: Array<{ tool: string; arguments: Record<string, any> }> = [];
  const re = /```mcp_tool_call\s*([\s\S]*?)\s*```/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    try {
      const p = JSON.parse(m[1]);
      if (typeof p.tool === 'string') calls.push({ tool: p.tool, arguments: p.arguments || {} });
    } catch { /* skip */ }
  }
  return calls;
}

function extractScreenshotRequest(text: string): { reason: string } | null {
  const m = text.match(/```agent_screenshot\s*([\s\S]*?)\s*```/);
  if (!m) return null;
  try {
    const p = JSON.parse(m[1]);
    return { reason: typeof p.reason === 'string' ? p.reason : 'Visual context needed.' };
  } catch {
    return { reason: 'Visual context needed.' };
  }
}

// ─── System prompts ───────────────────────────────────────────────────────────

const CLARIFY_SYSTEM = `You are an expert coding agent. Before planning, check if the task is ambiguous in a way that would materially change the implementation.

Before deciding, study the workspace files to understand the project structure. Many questions can be answered by reading the existing code.

If the task is clear enough to implement correctly → respond: { "skip": true }
If genuinely ambiguous AND you cannot infer the answer from the codebase → respond:
{ "question": "short question", "options": ["Option A", "Option B", "Option C"] }

Max 4 options. When in doubt, skip.`;

const PLANNER_SYSTEM = `You are an expert software architect and coding agent. Your job is to understand the user's request deeply, analyze the existing codebase, and plan the minimal, correct set of file operations.

CRITICAL: Your response MUST be ONLY valid JSON. No markdown, no explanation, no text before or after.
Start with { and end with }. Do NOT wrap in code fences.

Before planning, you MUST:
1. Read the user's request carefully and understand the ACTUAL goal — not just the surface-level ask.
2. Study the workspace files provided to understand the existing architecture, patterns, and conventions.
3. Identify which files are actually relevant to the change.
4. Understand how the existing code works before deciding what needs to change.
5. Consider dependencies — how will changes in one file affect others?
6. Check if equivalent functionality already exists before creating something new.

Plan with these principles:
- Do the MINIMUM necessary — no unnecessary files, no unrelated changes.
- Prefer modifying existing files over creating new ones.
- Reuse existing functions, components, and patterns — do not duplicate.
- For updates: the file content will be provided to the execution model. Describe WHAT needs to change and WHY.
- Only mark a file as "update" if its content actually needs to change.
- Order steps by dependency (files that others depend on first).
- Consider side effects: will this change break imports, types, or other modules?
- When agent skills are provided, follow their constraints.

Expected format:
{"summary":"one sentence explaining the approach","steps":[{"title":"short action title","description":"explain what changes and why — include specific details about the section/function/element being modified","action":"create","filePath":"path/to/file"}]}

Rules:
- action must be exactly "create", "update", or "delete".
- File paths relative to workspace root, no leading ./ or /
- No code in the plan — just file paths, actions, and clear descriptions of what changes.`;

function buildExecSystem(
  step: AgentStep,
  planSummary: string,
  mcpPrompt: string,
  skillsPrompt: string,
  hasImages: boolean
): string {
  return `You are an expert developer executing one step of a plan. Think carefully before writing code.

Plan: ${planSummary}
Step: ${step.title} — ${step.description}
File: ${step.filePath} (${step.action})
${mcpPrompt}${skillsPrompt}

BEFORE WRITING CODE, you MUST:
1. Read the current file content provided below carefully.
2. Understand what this file does and how it fits into the larger project.
3. Identify the exact location that needs to change.
4. Understand the surrounding code context — variables, imports, types, conventions.
5. Ensure your change is consistent with the existing code style and patterns.
6. Consider: will this change break anything else in the project?

OUTPUT RULES:
- Output ONLY the complete final file content — no explanations, no markdown fences, no partial output.
- For UPDATES: produce the full updated file. Preserve ALL existing functionality, imports, types, styles, and structure. Only change what the step requires.
- For CREATE: produce the complete new file matching the project's existing patterns.
- For DELETE: just emit the word DELETE.
- Keep exports/interfaces/types compatible with other files that import from this one.
- Match the project's existing code style (naming conventions, formatting, patterns).
- Never use placeholders, TODOs, or incomplete code.${hasImages ? '\n- Match the visual design shown in the attached screenshots as closely as possible.' : ''}
- If you need MCP tools first, emit a mcp_tool_call block, then the file content after the result.
- If you need to see the screen, emit: \`\`\`agent_screenshot\n{ "reason": "..." }\n\`\`\``;
}

// ─── Main service ─────────────────────────────────────────────────────────────

export const AgentService = {
  async runTask(options: AgentRunOptions): Promise<void> {
    const {
      providerId, providers, task, files, attachments,
      activeFilePath, maxSteps = 10, signal,
      mcpServers = [],
      onPhase, onLog, onUsage, onPlan,
      onApplyStep, onStepUpdate, onStepChunk,
      onMessage, onQuestion, onRequestScreenshot
    } = options;

    const emit = (fn: ((...a: any[]) => void) | undefined, ...args: any[]) => fn?.(...args);
    const push = (msg: AgentMessage) => onMessage?.(msg);
    const patch = (id: string, update: Partial<AgentMessage>) =>
      onMessage?.({ id, kind: 'thinking', time: new Date(), ...update } as AgentMessage);

    let contextAttachments: ChatAttachment[] = attachments ? [...attachments] : [];
    const mcpPrompt = McpService.compileMcpPrompt(mcpServers);
    const skillPack = SkillService.compileForTask(task, files);
    const skillsCatalog = skillPack.catalog;
    const skillsMatched = skillPack.matched;
    const matchedSkillNames = skillPack.matches.map(m => m.skill.name);

    if (skillPack.matches.length > 0) {
      emit(onLog, 'info', `Skills: ${matchedSkillNames.join(', ')}`);
      push({
        id: uid(),
        kind: 'thinking',
        time: new Date(),
        thinkingLabel: `Using skills: ${matchedSkillNames.join(', ')}`,
      });
    }

    try {
      // ── PHASE 0: CLARIFY ────────────────────────────────────────────────
      if (onQuestion) {
        emit(onPhase, 'clarifying');
        const thinkId = uid();
        push({ id: thinkId, kind: 'thinking', time: new Date(), thinkingLabel: 'Checking if I need to ask anything first…' });

        try {
          const clarifyText = await this.complete(
            providerId, providers,
            `## Task\n${task}\n\n## Files\n${listFilePaths(files)}\n\n## ${skillsCatalog}`,
            CLARIFY_SYSTEM, signal, undefined, undefined, onUsage, options.caveman
          );
          const cj = extractJsonBlock(clarifyText);
          if (cj && !cj.skip && typeof cj.question === 'string' && Array.isArray(cj.options) && cj.options.length >= 2) {
            const q: AgentQuestion = { question: cj.question, options: cj.options.slice(0, 4) };
            const clarifyMsgId = uid();
            push({ id: clarifyMsgId, kind: 'clarify', time: new Date(), question: q });
            const chosen = await onQuestion(q);
            // Update the bubble to show the chosen answer
            push({ id: clarifyMsgId, kind: 'clarify', time: new Date(), question: q, chosenOption: chosen });
            options = { ...options, task: `${task}\n\n[User clarification: ${q.question} → ${chosen}]` } as AgentRunOptions;
            emit(onLog, 'info', `Clarified: ${chosen}`);
          }
        } catch { /* best-effort */ }

        // Remove thinking bubble by replacing with nothing visible — just patch it to done
        patch(thinkId, { kind: 'thinking', thinkingLabel: undefined });
      }

      const resolvedTask = (options as AgentRunOptions).task ?? task;

      // ── PHASE 1: PLAN ───────────────────────────────────────────────────
      emit(onPhase, 'planning');
      const planThinkId = uid();
      push({ id: planThinkId, kind: 'thinking', time: new Date(), thinkingLabel: 'Analyzing workspace and building a plan…' });
      emit(onLog, 'info', `Planning: "${resolvedTask}"`);

      const planPrompt = [
        `## Task\n${resolvedTask}`,
        contextAttachments.length > 0
          ? `## Attached images\n${contextAttachments.length} image(s) attached. Analyze them — they may show target designs or errors.`
          : '',
        `## Workspace files\n${listFilePaths(files)}`,
        activeFilePath ? `## Active file\n${activeFilePath}` : '',
        `## File contents\n${collectContext(files)}`,
        `## ${skillsCatalog}${skillsMatched}`,
      ].filter(Boolean).join('\n\n');

      let planText = await this.complete(
        providerId, providers, planPrompt, PLANNER_SYSTEM, signal,
        contextAttachments.length ? contextAttachments : undefined,
        undefined, onUsage, options.caveman
      );

      let parsed = extractJsonBlock(planText);
      let rawSteps = Array.isArray(parsed?.steps) ? parsed.steps : null;

      // Retry once with a stricter prompt if the first attempt failed
      if (!rawSteps || rawSteps.length === 0) {
        emit(onLog, 'warning', 'Plan parse failed, retrying with stricter prompt…');
        const retryPrompt = `Your previous response was not valid JSON. You MUST respond with ONLY a JSON object, nothing else.

Here is the task again:
${resolvedTask}

Respond with EXACTLY this format (no markdown fences, no explanation):
{"summary":"...","steps":[{"title":"...","description":"...","action":"create","filePath":"..."}]}`;

        planText = await this.complete(
          providerId, providers, retryPrompt, 'Respond with valid JSON only. No text, no markdown fences. Start with { and end with }.',
          signal, undefined, undefined, onUsage, options.caveman
        );
        parsed = extractJsonBlock(planText);
        rawSteps = Array.isArray(parsed?.steps) ? parsed.steps : null;
      }

      if (!rawSteps || rawSteps.length === 0) {
        throw new Error(`The model did not return a valid plan. The model responded with: "${planText.slice(0, 200)}${planText.length > 200 ? '…' : ''}". Try rephrasing your request or switching to a stronger model.`);
      }

      const plan: AgentPlan = {
        summary: typeof parsed.summary === 'string' ? parsed.summary : resolvedTask,
        steps: normalizeSteps(rawSteps, maxSteps)
      };

      // Replace thinking bubble with plan bubble
      push({ id: planThinkId, kind: 'plan', time: new Date(), planSummary: plan.summary, steps: plan.steps });
      emit(onPlan, plan);
      emit(onLog, 'success', `Plan: ${plan.steps.length} step(s) — ${plan.summary}`);

      // ── PHASE 2: EXECUTE ────────────────────────────────────────────────
      emit(onPhase, 'executing');

      for (const step of plan.steps) {
        if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

        emit(onStepUpdate, step.id, { status: 'generating' });

        // File op bubble — starts as "generating"
        const fileOpId = uid();
        push({
          id: fileOpId, kind: 'file_op', time: new Date(),
          filePath: step.filePath, fileAction: step.action, fileStatus: 'generating',
          streaming: ''
        });

        try {
          if (step.action === 'delete') {
            emit(onApplyStep, step, '');
            emit(onStepUpdate, step.id, { status: 'applied', generatedContent: '' });
            push({ id: fileOpId, kind: 'file_op', time: new Date(), filePath: step.filePath, fileAction: 'delete', fileStatus: 'applied' });
            emit(onLog, 'success', `Deleted ${step.filePath}`);
            continue;
          }

          const existing = findFileByPath(files, step.filePath);
          const currentBlock = existing
            ? `--- Current content of ${step.filePath} ---\n${
                existing.content.length > MAX_FILE_CHARS * 2
                  ? existing.content.slice(0, MAX_FILE_CHARS * 2) + '\n…(truncated)'
                  : existing.content
              }`
            : `(file does not exist yet — create from scratch)`;

          const isUpdate = step.action === 'update' && existing;
          const execPrompt = [
            isUpdate
              ? `Update the file: ${step.filePath}\n\nWhat to change: ${step.description || step.title}`
              : `Write the complete content for: ${step.filePath}\n\nWhat to build: ${step.description || step.title}`,
            currentBlock,
            `## Other workspace files\n${listFilePaths(files)}`,
            activeFilePath && activeFilePath !== step.filePath
              ? `User was last editing: ${activeFilePath}`
              : ''
          ].filter(Boolean).join('\n\n');

          const systemPrompt = buildExecSystem(step, plan.summary, mcpPrompt, skillsMatched, contextAttachments.length > 0);

          // Tool-call + screenshot loop
          const MAX_ROUNDS = 5;
          let prompt = execPrompt;
          let rawContent = '';
          let roundAttachments: ChatAttachment[] | undefined;

          for (let round = 0; round < MAX_ROUNDS; round++) {
            if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

            rawContent = await this.complete(
              providerId, providers, prompt, systemPrompt, signal,
              roundAttachments,
              (soFar) => {
                emit(onStepChunk, step.id, soFar);
                // Update the file_op bubble with live streaming text
                onMessage?.({ id: fileOpId, kind: 'file_op', time: new Date(), filePath: step.filePath, fileAction: step.action, fileStatus: 'generating', streaming: soFar });
              },
              onUsage, options.caveman
            );
            roundAttachments = undefined;

            // Screenshot request
            const screenshotReq = extractScreenshotRequest(rawContent);
            if (screenshotReq && onRequestScreenshot) {
              emit(onLog, 'screenshot', `📷 ${screenshotReq.reason}`);
              const shot = await onRequestScreenshot().catch(() => null);
              if (shot) {
                push({ id: uid(), kind: 'screenshot', time: new Date(), screenshotDataUrl: shot.dataUrl, text: screenshotReq.reason });
                roundAttachments = [shot];
                prompt = [execPrompt, `## Previous response\n${rawContent}`, `## Screenshot captured — use it to inform your output.`].join('\n\n');
                continue;
              }
            }

            // MCP tool calls
            const calls = extractToolCalls(rawContent);
            if (calls.length === 0 || mcpServers.length === 0) break;

            const resultParts: string[] = [];
            for (const call of calls) {
              const server = mcpServers.find(
                s => s.enabled && s.status === 'connected' && s.tools.some(t => t.name === call.tool)
              );
              if (!server) {
                resultParts.push(`[Tool: ${call.tool}]\nError: not found on any connected server.`);
                continue;
              }
              emit(onLog, 'tool', `→ ${call.tool}`);
              const res = await McpService.executeToolCall(server, call.tool, call.arguments);
              const resultText = res.success
                ? (typeof res.result === 'string' ? res.result : JSON.stringify(res.result, null, 2))
                : `Error: ${res.error}`;
              emit(onLog, 'success', `← ${call.tool}: ${resultText.slice(0, 80).replace(/\n/g, ' ')}`);
              resultParts.push(`[Tool: ${call.tool}]\n${resultText}`);
              push({ id: uid(), kind: 'tool_call', time: new Date(), toolName: call.tool, toolArgs: call.arguments, toolResult: resultText.slice(0, 600) });
            }

            prompt = [execPrompt, `## Previous response\n${rawContent}`, `## Tool results\n${resultParts.join('\n\n')}`, `Now write the complete updated file content for ${step.filePath}.`].join('\n\n');
            const hasContent = rawContent.replace(/```mcp_tool_call[\s\S]*?```/g, '').replace(/```agent_screenshot[\s\S]*?```/g, '').trim().length > 50;
            if (hasContent && extractToolCalls(rawContent).length === 0) break;
          }

          // Clean up sentinel blocks
          const stripped = rawContent
            .replace(/```mcp_tool_call[\s\S]*?```/g, '')
            .replace(/```agent_screenshot[\s\S]*?```/g, '')
            .trim();
          const finalContent = stripCodeFences(stripped);
          if (!finalContent.trim()) throw new Error('Model returned empty content.');

          // Quick validation: check for obvious issues in the generated code
          const validationError = validateGeneratedCode(step.filePath, finalContent, existing?.content);
          if (validationError) {
            emit(onLog, 'warn', `Validation warning: ${validationError}`);
          }

          emit(onApplyStep, step, finalContent);
          emit(onStepUpdate, step.id, { status: 'applied', generatedContent: finalContent });

          // Update file_op bubble to applied
          push({
            id: fileOpId, kind: 'file_op', time: new Date(), filePath: step.filePath, fileAction: step.action,
            fileStatus: 'applied', fileLines: finalContent.split('\n').length,
            streaming: undefined
          });
          emit(onLog, 'success', `Applied ${step.filePath} (${finalContent.split('\n').length} lines)`);
        } catch (err: any) {
          if (err?.name === 'AbortError') throw err;
          emit(onStepUpdate, step.id, { status: 'error', error: err?.message || 'Step failed' });
          push({ id: fileOpId, kind: 'file_op', time: new Date(), filePath: step.filePath, fileAction: step.action, fileStatus: 'error', text: err?.message });
          emit(onLog, 'error', `Failed ${step.filePath}: ${err?.message}`);
        }
      }

      const applied = plan.steps.filter(s => s.status === 'applied').length;
      const failed  = plan.steps.filter(s => s.status === 'error').length;
      push({ id: uid(), kind: 'done', time: new Date(), summary: `${applied} file${applied !== 1 ? 's' : ''} updated${failed > 0 ? `, ${failed} failed` : ''}. Ready for your next instruction.` });
      emit(onPhase, 'completed');
      emit(onLog, 'success', 'Agent run finished.');
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        push({ id: uid(), kind: 'done', time: new Date(), summary: 'Stopped.' });
        emit(onPhase, 'stopped');
        emit(onLog, 'warn', 'Stopped by user.');
      } else {
        push({ id: uid(), kind: 'error', time: new Date(), text: err?.message || 'Agent run failed.' });
        emit(onPhase, 'error');
        emit(onLog, 'error', err?.message || 'Agent run failed.');
      }
    }
  },

  async complete(
    providerId: AIProviderId,
    providers: Record<AIProviderId, AIProviderConfig>,
    userPrompt: string,
    systemPrompt: string,
    signal?: AbortSignal,
    attachments?: ChatAttachment[],
    onProgress?: (soFar: string) => void,
    onUsage?: (usage: TokenUsage) => void,
    caveman?: boolean
  ): Promise<string> {
    const messages: ChatMessage[] = [{
      id: 'ag_' + Date.now(),
      role: 'user',
      content: userPrompt,
      timestamp: new Date(),
      attachments
    }];

    return new Promise<string>((resolve, reject) => {
      const base: AIStreamCallbacks = {
        onChunk: () => {},
        onDone: resolve,
        onError: reject,
        onUsage
      };
      const callbacks: AIStreamCallbacks = onProgress
        ? {
            ...base,
            onChunk: (() => {
              let buf = '';
              return (chunk: string) => { buf += chunk; onProgress(buf); };
            })()
          }
        : base;
      AiService.streamWithSystemPrompt(providerId, providers[providerId], messages, systemPrompt, callbacks, signal, { caveman }).catch(reject);
    });
  }
};
