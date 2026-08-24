import { FileItem } from '../../types/ide';
import { AgentSkill, SkillMatch } from '../../types/skill';
import { FsService } from '../fileSystem/fsService';

const ENABLED_KEY = 'nova_ide_skills_enabled';
const MAX_SKILL_BODY_CHARS = 6000;
const MAX_TOTAL_SKILL_CHARS = 14000;

const bundledModules = {
  ...import.meta.glob('../../../skills/**/SKILL.md', {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
  ...import.meta.glob('../../../.agents/skills/**/SKILL.md', {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
} as Record<string, string>;

function parseFrontmatter(content: string): { meta: Record<string, string>; body: string } {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return { meta: {}, body: content.trim() };

  const meta: Record<string, string> = {};
  for (const line of match[1].split('\n')) {
    const m = line.match(/^([\w-]+):\s*(.+)$/);
    if (m) meta[m[1]] = m[2].replace(/^['"]|['"]$/g, '').trim();
  }
  return { meta, body: match[2].trim() };
}

function skillIdFromPath(skillPath: string): string {
  return skillPath
    .replace(/\\/g, '/')
    .replace(/\/SKILL\.md$/i, '')
    .replace(/^(\.\.\/)+/, '')
    .replace(/^skills\//, 'skills/');
}

function normalizeSkillPath(raw: string): string {
  return raw.replace(/\\/g, '/').replace(/^(\.\.\/)+skills\//, 'skills/');
}

function parseSkillFile(path: string, content: string, source: AgentSkill['source']): AgentSkill | null {
  const normalized = normalizeSkillPath(path);
  if (!normalized.toLowerCase().endsWith('skill.md')) return null;

  const { meta, body } = parseFrontmatter(content);
  const id = skillIdFromPath(normalized);
  const folderName = id.split('/').pop() || id;

  return {
    id,
    name: meta.name || folderName,
    description: meta.description || '',
    body,
    path: normalized,
    source,
    enabled: true,
  };
}

function loadEnabledMap(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(ENABLED_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function applyEnabledState(skills: AgentSkill[]): AgentSkill[] {
  const map = loadEnabledMap();
  return skills.map(s => ({
    ...s,
    enabled: map[s.id] !== undefined ? map[s.id] : true,
  }));
}

function loadBundledSkills(): AgentSkill[] {
  const skills: AgentSkill[] = [];
  for (const [path, content] of Object.entries(bundledModules)) {
    const parsed = parseSkillFile(path, content, 'bundled');
    if (parsed) skills.push(parsed);
  }
  return skills;
}

function loadWorkspaceSkills(files: FileItem[]): AgentSkill[] {
  const skills: AgentSkill[] = [];
  const flat = flattenFiles(files);

  for (const file of flat) {
    if (file.isFolder) continue;
    const p = file.path.replace(/\\/g, '/');
    if (!/^skills\/[^/]+\/SKILL\.md$/i.test(p)) continue;
    const parsed = parseSkillFile(p, file.content, 'workspace');
    if (parsed) skills.push(parsed);
  }
  return skills;
}

function flattenFiles(files: FileItem[]): FileItem[] {
  const out: FileItem[] = [];
  const visit = (list: FileItem[]) => {
    for (const f of list) {
      out.push(f);
      if (f.isFolder && f.children) visit(f.children);
    }
  };
  visit(files);
  return out;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(w => w.length > 2);
}

function scoreSkill(task: string, skill: AgentSkill): number {
  const taskTokens = new Set(tokenize(task));
  const haystack = `${skill.name} ${skill.description} ${skill.id}`.toLowerCase();
  const skillTokens = tokenize(haystack);
  let score = 0;
  for (const t of skillTokens) {
    if (taskTokens.has(t)) score += 2;
  }
  for (const phrase of skill.description.toLowerCase().split(/[,;—–-]/)) {
    const p = phrase.trim();
    if (p.length > 8 && task.toLowerCase().includes(p)) score += 5;
  }
  if (task.toLowerCase().includes(skill.name.toLowerCase())) score += 8;
  return score;
}

export const SKILL_TEMPLATE = `---
name: my-skill
description: Describe when the agent should use this skill.
---

# My Skill

Write instructions here. The agent reads this when the task matches your description.
`;

export const SkillService = {
  getAllSkills(files: FileItem[]): AgentSkill[] {
    const bundled = loadBundledSkills();
    const workspace = loadWorkspaceSkills(files);
    const byId = new Map<string, AgentSkill>();

    for (const s of bundled) byId.set(s.id, s);
    for (const s of workspace) byId.set(s.id, s);

    return applyEnabledState(Array.from(byId.values())).sort((a, b) => a.name.localeCompare(b.name));
  },

  getEnabledSkills(files: FileItem[]): AgentSkill[] {
    return this.getAllSkills(files).filter(s => s.enabled);
  },

  matchSkills(task: string, skills: AgentSkill[]): SkillMatch[] {
    const enabled = skills.filter(s => s.enabled);
    const scored = enabled
      .map(skill => ({ skill, score: scoreSkill(task, skill) }))
      .filter(m => m.score > 0)
      .sort((a, b) => b.score - a.score);

    if (scored.length > 0) return scored;

    // No keyword hit — include skills whose description mentions broad triggers
    const fallback = enabled.filter(s =>
      /design|ui|roblox|react|css|html|test|review/i.test(`${s.description} ${task}`)
    );
    if (fallback.length > 0) {
      return fallback.map(skill => ({ skill, score: 1 }));
    }

    return [];
  },

  compileCatalog(skills: AgentSkill[]): string {
    const enabled = skills.filter(s => s.enabled);
    if (enabled.length === 0) {
      return 'No agent skills are enabled. Add SKILL.md files under skills/ or enable skills in the Skills panel.';
    }
    const lines = enabled.map(
      s => `- **${s.name}** (\`${s.id}\`): ${s.description || '(no description)'}`
    );
    return `Available agent skills (follow when relevant):\n${lines.join('\n')}`;
  },

  compileMatchedSkills(matches: SkillMatch[]): string {
    if (matches.length === 0) return '';

    let budget = MAX_TOTAL_SKILL_CHARS;
    const blocks: string[] = [];

    for (const { skill, score } of matches) {
      let body = skill.body;
      if (body.length > MAX_SKILL_BODY_CHARS) {
        body = body.slice(0, MAX_SKILL_BODY_CHARS) + '\n…(skill truncated)';
      }
      const block = `### Skill: ${skill.name} (match score ${score})\nPath: ${skill.path}\n\n${body}`;
      if (block.length > budget) break;
      budget -= block.length;
      blocks.push(block);
    }

    if (blocks.length === 0) return '';
    return `\n\n## Active skills for this task\nFollow these instructions when they apply:\n\n${blocks.join('\n\n---\n\n')}`;
  },

  compileForTask(task: string, files: FileItem[]): { catalog: string; matched: string; matches: SkillMatch[] } {
    const all = this.getEnabledSkills(files);
    const matches = this.matchSkills(task, all);
    return {
      catalog: this.compileCatalog(all),
      matched: this.compileMatchedSkills(matches),
      matches,
    };
  },

  setSkillEnabled(id: string, enabled: boolean): void {
    const map = loadEnabledMap();
    map[id] = enabled;
    localStorage.setItem(ENABLED_KEY, JSON.stringify(map));
  },

  createSkillInWorkspace(
    files: FileItem[],
    skillFolderName: string,
    content = SKILL_TEMPLATE
  ): { files: FileItem[]; path: string } {
    const safe = skillFolderName.trim().replace(/[^a-z0-9-_]/gi, '-').replace(/^-+|-+$/g, '') || 'my-skill';
    const path = `skills/${safe}/SKILL.md`;
    const result = FsService.writeFileAtPath(files, path, content);
    return { path, files: result.files };
  },
};
