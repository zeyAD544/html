export interface AgentSkill {
  /** Stable id, e.g. skills/observatory-design */
  id: string;
  name: string;
  description: string;
  body: string;
  path: string;
  source: 'bundled' | 'workspace';
  enabled: boolean;
}

export interface SkillMatch {
  skill: AgentSkill;
  score: number;
}
