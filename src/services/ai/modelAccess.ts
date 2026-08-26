import { AIProviderId } from '../../types/ai';

/**
 * Model access policy (strict):
 *  - The FREE model works everywhere (Chat + Agent) for everyone.
 *  - EVERY other model — platform or personal-key — works in Chat for
 *    everyone, but Agent use requires the Pro role (or staff).
 */

export const AGENT_ALLOWED_ROLES = ['pro', 'super_admin', 'admin', 'moderator', 'analyst'];

/** Display names for ranks shown in the UI (internal values stay opaque). */
export const RANK_LABELS: Record<string, string> = {
  super_admin: 'Owner',
  admin: 'Admin',
  moderator: 'Moderator',
  analyst: 'Analyst',
  pro: 'Pro',
  user: 'Member',
};

/** Ordered rank tiers used for the "intended rank" picker (lowest → highest). */
export const RANK_TIERS: { value: string; label: string; roles: string[] }[] = [
  { value: 'user', label: 'Member (everyone)', roles: ['super_admin', 'admin', 'moderator', 'analyst', 'pro', 'user'] },
  { value: 'pro', label: 'Pro', roles: ['super_admin', 'admin', 'moderator', 'analyst', 'pro'] },
  { value: 'staff', label: 'Staff only', roles: ['super_admin', 'admin', 'moderator', 'analyst'] },
];

export function canUseAgentModels(role?: string): boolean {
  return !!role && AGENT_ALLOWED_ROLES.includes(role);
}

/** Single source of truth: may this user run this model in AGENT mode? */
export function agentModelAllowed(opts: {
  role?: string;
  providerId: AIProviderId;
  modelId?: string;
  freeModelId?: string | null;
}): boolean {
  if (opts.freeModelId && opts.modelId && opts.modelId === opts.freeModelId) return true;
  return canUseAgentModels(opts.role);
}
