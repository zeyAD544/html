import { AIStreamCallbacks, TokenUsage } from '../../types/ai';

// Caveman: grab every token the model gives us, wherever it hides.

export function harvestUsage(
  callbacks: AIStreamCallbacks,
  usage: Partial<Omit<TokenUsage, 'source'>>,
  source: string
): void {
  const { inputTokens, outputTokens, totalTokens } = usage;
  if (inputTokens == null && outputTokens == null && totalTokens == null) return;
  callbacks.onUsage?.({
    inputTokens: inputTokens != null ? Math.max(0, Math.round(inputTokens)) : undefined,
    outputTokens: outputTokens != null ? Math.max(0, Math.round(outputTokens)) : undefined,
    totalTokens: totalTokens != null ? Math.max(0, Math.round(totalTokens)) : undefined,
    source
  });
}

export function formatTokenCount(n?: number): string {
  if (n == null) return '—';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(n >= 10_000 ? 0 : 1)}K`;
  return String(n);
}

export interface UsageAccumulator {
  inputTokens: number;
  outputTokens: number;
  requests: number;
}

export function createUsageAccumulator(): UsageAccumulator {
  return { inputTokens: 0, outputTokens: 0, requests: 0 };
}

export function accumulateUsage(acc: UsageAccumulator, usage: TokenUsage): void {
  acc.requests += 1;
  acc.inputTokens += usage.inputTokens ?? 0;
  acc.outputTokens += usage.outputTokens ?? (
    usage.totalTokens != null && usage.inputTokens != null
      ? Math.max(0, usage.totalTokens - usage.inputTokens)
      : 0
  );
}
