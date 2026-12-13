import type { VerdictSummary } from "../../domain/events";
import type { FactCheck, FactCheckStatus } from "../../domain/FactCheck";
import type { EvidenceSource, VerdictKind } from "../../domain/Verdict";

/**
 * Модель читання (read model, CQRS): плоский DTO для UI.
 * UI ніколи не отримує сам агрегат, лише цю проєкцію.
 */
export interface ClaimReport {
  id: number;
  statement: string;
  quote: string;
  verdict: VerdictKind;
  reason: string;
  source: EvidenceSource;
  independentAnswers: string[];
  knowledge: { title: string; url: string } | null;
}

export interface FactCheckReport {
  id: string;
  status: FactCheckStatus;
  startedAt: string;
  questionPreview: string;
  answerPreview: string;
  summary: VerdictSummary;
  claims: ClaimReport[];
  failureReason: string | null;
}

const preview = (text: string, n = 120) => (text.length > n ? text.slice(0, n - 1) + "…" : text);

export function projectReport(check: FactCheck): FactCheckReport {
  return {
    id: check.id.value,
    status: check.status,
    startedAt: check.startedAt.toISOString(),
    questionPreview: preview(check.question),
    answerPreview: preview(check.answer),
    summary: check.summary(),
    failureReason: check.failureReason,
    claims: check.claims.map((c) => ({
      id: c.id.value,
      statement: c.statement,
      quote: c.quote,
      verdict: c.verdict?.kind ?? "uncertain",
      reason: c.verdict?.reason ?? "",
      source: c.verdict?.source ?? "none",
      independentAnswers: [...(c.evidence?.independentAnswers ?? [])],
      knowledge: c.evidence?.knowledge
        ? { title: c.evidence.knowledge.title, url: c.evidence.knowledge.url }
        : null,
    })),
  };
}
