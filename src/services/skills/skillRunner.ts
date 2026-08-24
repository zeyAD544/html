export type SkillSearchMode = 'design-system' | 'domain' | 'stack';

export interface SkillSearchRequest {
  skillId?: string;
  query: string;
  mode: SkillSearchMode;
  domain?: string;
  stack?: string;
  projectName?: string;
  variance?: number;
  motion?: number;
  density?: number;
  maxResults?: number;
}

export interface SkillSearchResponse {
  success: boolean;
  output?: string;
  error?: string;
}

export async function runSkillSearch(req: SkillSearchRequest, signal?: AbortSignal): Promise<string> {
  const res = await fetch('/api/skills/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
    signal,
  });

  const data: SkillSearchResponse = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.error || `Skill search failed (${res.status})`);
  }
  return (data.output || '').trim();
}

/** Run ui-ux-pro-max searches for a UI/design agent task. */
export async function runUiUxProMaxIntelligence(
  task: string,
  signal?: AbortSignal
): Promise<{ combined: string; searches: Array<{ label: string; output: string }> }> {
  const designQuery = task
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120) || 'AI coding IDE developer tool dark productivity';

  const searches: Array<{ label: string; req: SkillSearchRequest }> = [
    {
      label: 'design-system',
      req: {
        skillId: 'ui-ux-pro-max',
        query: designQuery,
        mode: 'design-system',
        projectName: 'ZeyAD IDE',
        variance: 6,
        motion: 4,
        density: 7,
      },
    },
    {
      label: 'ux-accessibility',
      req: {
        skillId: 'ui-ux-pro-max',
        query: 'keyboard focus visible touch target dark dashboard',
        mode: 'domain',
        domain: 'ux',
        maxResults: 5,
      },
    },
    {
      label: 'html-tailwind',
      req: {
        skillId: 'ui-ux-pro-max',
        query: 'focus ring button touch target semantic tokens',
        mode: 'stack',
        stack: 'html-tailwind',
        maxResults: 6,
      },
    },
  ];

  const results: Array<{ label: string; output: string }> = [];

  for (const { label, req } of searches) {
    try {
      const output = await runSkillSearch(req, signal);
      if (output) results.push({ label, output });
    } catch {
      /* continue with other searches */
    }
  }

  if (results.length === 0) {
    return { combined: '', searches: [] };
  }

  const combined = [
    '## ui-ux-pro-max live intelligence',
    'The agent ran the ui-ux-pro-max skill search tool. Apply these recommendations when editing UI files (.tsx, .css, .html).',
    ...results.map(r => `### ${r.label}\n${r.output}`),
  ].join('\n\n');

  return { combined, searches: results };
}

export function isUiDesignTask(task: string): boolean {
  return /\b(design|redesign|ui|ux|style|styling|css|scss|layout|frontend|visual|interface|component|theme|palette|typography|enhance|polish|beautiful|prettier|look\s+and\s+feel|site|page|landing|dashboard|chrome|modal|panel|button|accessibility|a11y)\b/i.test(
    task
  );
}

export function isUiFilePath(filePath: string): boolean {
  return /\.(tsx?|jsx?|css|html|vue|svelte)$/i.test(filePath);
}
