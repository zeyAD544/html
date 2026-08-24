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
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidates = [fenced?.[1], text].filter(Boolean) as string[];
  for (const c of candidates) {
    const s = c.indexOf('{');
    const e = c.lastIndexOf('}');
    if (s === -1 || e === -1 || e <= s) continue;
    try { return JSON.parse(c.slice(s, e + 1)); } catch { /* next */ }
  }
  return null;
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

If clear enough → respond: { "skip": true }
If genuinely ambiguous → respond:
{ "question": "short question", "options": ["Option A", "Option B", "Option C"] }

Max 4 options. Do not ask about things you can infer from workspace files. When in doubt, skip.`;

const PLANNER_SYSTEM = `You are an autonomous coding agent. Plan the minimal set of file operations to implement the task.

Respond with STRICT JSON only:
{
  "summary": "one sentence describing the change",
  "steps": [
    { "title": "...", "description": "...", "action": "create"|"update"|"delete", "filePath": "path/to/file" }
  ]
}

Rules:
- Minimum steps needed. No unnecessary files.
- File paths relative to workspace root, no leading ./ or /
- Use "update" for existing files, "create" for new, "delete" to remove.
- Order by dependency.
- No code in the plan.
- When agent skills are provided, follow their constraints in step choices.`;

function buildExecSystem(
  step: AgentStep,
  planSummary: string,
  mcpPrompt: string,
  skillsPrompt: string,
  hasImages: boolean
): string {
  return `You are an autonomous coding agent executing one step of a plan.

Plan: ${planSummary}
Step: ${step.title} — ${step.description}
File: ${step.filePath} (${step.action})
${mcpPrompt}${skillsPrompt}

OUTPUT RULES:
- Output ONLY the complete final file content. No fences, no explanation.
- Production quality: clean, consistent with the rest of the workspace.
- Keep exports/interfaces compatible with other files.
- Never use placeholders or TODOs.${hasImages ? '\n- Match the visual design shown in the attached screenshots as closely as possible.' : ''}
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
            CLARIFY_SYSTEM, signal, undefined, undefined, onUsage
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

      const planText = await this.complete(
        providerId, providers, planPrompt, PLANNER_SYSTEM, signal,
        contextAttachments.length ? contextAttachments : undefined,
        undefined, onUsage
      );

      const parsed = extractJsonBlock(planText);
      const rawSteps = Array.isArray(parsed?.steps) ? parsed.steps : null;
      if (!rawSteps || rawSteps.length === 0) {
        throw new Error('The model did not return a valid plan. Try rephrasing or switching to a stronger model.');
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

          const execPrompt = [
            `Write the complete content for: ${step.filePath}`,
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
              onUsage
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

            prompt = [execPrompt, `## Previous response\n${rawContent}`, `## Tool results\n${resultParts.join('\n\n')}`, `Now write the complete file content for ${step.filePath}.`].join('\n\n');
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

          emit(onApplyStep, step, finalContent);
          emit(onStepUpdate, step.id, { status: 'applied', generatedContent: finalContent });

          // Update file_op bubble to applied
          push({
            id: fileOpId, kind: 'file_op', time: new Date(),
            filePath: step.filePath, fileAction: step.action,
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
    onUsage?: (usage: TokenUsage) => void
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
      AiService.streamWithSystemPrompt(providerId, providers[providerId], messages, systemPrompt, callbacks, signal).catch(reject);
    });
  }
};
