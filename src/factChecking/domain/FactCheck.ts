import { AggregateRoot } from "../../shared/domain/AggregateRoot";
import { DomainError } from "../../shared/domain/DomainError";
import { Claim, type ClaimDraft } from "./Claim";
import { Evidence, KnowledgeExcerpt } from "./Evidence";
import type { FactCheckEvent, VerdictSummary } from "./events";
import type { VerdictPolicy } from "./services/VerdictPolicy";
import { Verdict, type EvidenceSource, type VerdictKind } from "./Verdict";

export const MAX_CLAIMS = 8;
export const MAX_ANSWER_CHARS = 8000;
export const MIN_ANSWER_CHARS = 20;

export class FactCheckId {
  constructor(readonly value: string) {
    if (!value) throw new DomainError("Порожній ідентифікатор перевірки.");
  }
  static generate(): FactCheckId {
    return new FactCheckId(crypto.randomUUID());
  }
  equals(other: FactCheckId): boolean {
    return this.value === other.value;
  }
  toString(): string {
    return this.value;
  }
}

/**
 * Життєвий цикл перевірки (скінченний автомат):
 * started → claimsExtracted → evidenceCollected → completed
 *     └──────────────┴────────────────┴────────→ failed
 * Якщо фактів немає: started → completed.
 */
export type FactCheckStatus = "started" | "claimsExtracted" | "evidenceCollected" | "completed" | "failed";

/**
 * Агрегат «Перевірка відповіді AI». Інваріанти:
 *  - текст для перевірки не коротший за MIN_ANSWER_CHARS, обрізається до MAX_ANSWER_CHARS;
 *  - не більше MAX_CLAIMS тверджень, ідентифікатори 1..n;
 *  - кроки йдуть строго за станами автомата;
 *  - докази мають бути зібрані для КОЖНОГО твердження;
 *  - кожен вердикт проходить через VerdictPolicy (не впевненіший за докази);
 *  - завершену перевірку не можна провалити чи змінити.
 */
export class FactCheck extends AggregateRoot<FactCheckId> {
  private _status: FactCheckStatus = "started";
  private _claims: Claim[] = [];
  private _language = "uk";
  private _failureReason: string | null = null;

  private constructor(
    id: FactCheckId,
    readonly question: string,
    readonly answer: string,
    readonly startedAt: Date,
  ) {
    super(id);
  }

  // ───────── фабрика ─────────
  static start(params: { id?: FactCheckId; question: string; answer: string; now?: Date }): FactCheck {
    const answer = (params.answer ?? "").trim();
    if (answer.length < MIN_ANSWER_CHARS) throw new DomainError("Текст закороткий для перевірки фактів.");
    const check = new FactCheck(
      params.id ?? FactCheckId.generate(),
      (params.question ?? "").trim(),
      answer.slice(0, MAX_ANSWER_CHARS),
      params.now ?? new Date(),
    );
    check.emit({ type: "FactCheckStarted" });
    return check;
  }

  // ───────── поведінка ─────────
  recordClaims(drafts: readonly ClaimDraft[], language: string): void {
    this.ensureStatus("started", "Твердження вже виділено.");
    this._language = /^[a-z]{2,3}$/.test(language) ? language : "uk";
    this._claims = drafts
      .filter((d) => d && typeof d.statement === "string" && d.statement.trim())
      .slice(0, MAX_CLAIMS)
      .map((d, i) => Claim.create(i + 1, d));

    if (this._claims.length === 0) {
      this._status = "completed";
      this.emit({ type: "FactCheckCompleted", summary: this.summary() });
      return;
    }
    this._status = "claimsExtracted";
    this.emit({ type: "ClaimsExtracted", claimCount: this._claims.length });
  }

  attachEvidence(evidenceByClaim: ReadonlyMap<number, Evidence>): void {
    this.ensureStatus("claimsExtracted", "Докази збираються лише після виділення тверджень.");
    const missing = this._claims.filter((c) => !evidenceByClaim.has(c.id.value));
    if (missing.length)
      throw new DomainError(`Немає доказів для тверджень: ${missing.map((c) => c.id.value).join(", ")}.`);
    for (const claim of this._claims) claim.attachEvidence(evidenceByClaim.get(claim.id.value)!);
    this._status = "evidenceCollected";
    this.emit({
      type: "EvidenceCollected",
      withKnowledge: this._claims.filter((c) => c.evidence?.hasKnowledge).length,
    });
  }

  judge(rawVerdicts: ReadonlyMap<number, Verdict>, policy: VerdictPolicy): void {
    this.ensureStatus("evidenceCollected", "Вердикт виноситься лише після збору доказів.");
    for (const claim of this._claims) {
      const raw = rawVerdicts.get(claim.id.value) ?? Verdict.uncertain("Перевіряльник не дав вердикту.");
      claim.assignVerdict(policy.reconcile(raw, claim.evidence));
    }
    this._status = "completed";
    this.emit({ type: "FactCheckCompleted", summary: this.summary() });
  }

  fail(reason: string): void {
    if (this._status === "completed" || this._status === "failed") {
      throw new DomainError("Перевірку вже завершено.");
    }
    this._status = "failed";
    this._failureReason = reason;
    this.emit({ type: "FactCheckFailed", reason });
  }

  // ───────── стан ─────────
  get status(): FactCheckStatus {
    return this._status;
  }
  get claims(): readonly Claim[] {
    return this._claims;
  }
  get language(): string {
    return this._language;
  }
  get failureReason(): string | null {
    return this._failureReason;
  }
  get isFinished(): boolean {
    return this._status === "completed" || this._status === "failed";
  }

  summary(): VerdictSummary {
    const s: VerdictSummary = { supported: 0, contradicted: 0, uncertain: 0 };
    for (const c of this._claims) if (c.verdict) s[c.verdict.kind]++;
    return s;
  }

  // ───────── внутрішнє ─────────
  private ensureStatus(expected: FactCheckStatus, message: string): void {
    if (this._status !== expected) throw new DomainError(message);
  }

  private emit(event: DistributiveOmit<FactCheckEvent, "aggregateId" | "occurredAt">): void {
    this.record({ ...event, aggregateId: this.id.value, occurredAt: new Date() } as FactCheckEvent);
  }

  // ───────── знімок для репозиторію ─────────
  toSnapshot(): FactCheckSnapshot {
    return {
      id: this.id.value,
      question: this.question,
      answer: this.answer,
      startedAt: this.startedAt.toISOString(),
      status: this._status,
      language: this._language,
      failureReason: this._failureReason,
      claims: this._claims.map((c) => ({
        statement: c.statement,
        quote: c.quote,
        question: c.question,
        searchQuery: c.searchQuery,
        evidence: c.evidence
          ? {
              independentAnswers: [...c.evidence.independentAnswers],
              knowledge: c.evidence.knowledge ? { ...c.evidence.knowledge } : null,
            }
          : null,
        verdict: c.verdict
          ? { kind: c.verdict.kind, reason: c.verdict.reason, source: c.verdict.source }
          : null,
      })),
    };
  }

  static restore(s: FactCheckSnapshot): FactCheck {
    const check = new FactCheck(new FactCheckId(s.id), s.question, s.answer, new Date(s.startedAt));
    check._status = s.status;
    check._language = s.language;
    check._failureReason = s.failureReason;
    check._claims = s.claims.map((c, i) => {
      const claim = Claim.create(i + 1, c);
      if (c.evidence) {
        const k = c.evidence.knowledge;
        claim.attachEvidence(
          Evidence.of(c.evidence.independentAnswers, k ? new KnowledgeExcerpt(k.title, k.url, k.text) : null),
        );
      }
      if (c.verdict) claim.assignVerdict(Verdict.of(c.verdict.kind, c.verdict.reason, c.verdict.source));
      return claim;
    });
    return check;
  }
}

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

export interface FactCheckSnapshot {
  id: string;
  question: string;
  answer: string;
  startedAt: string;
  status: FactCheckStatus;
  language: string;
  failureReason: string | null;
  claims: Array<{
    statement: string;
    quote: string;
    question: string;
    searchQuery: string;
    evidence: {
      independentAnswers: string[];
      knowledge: { title: string; url: string; text: string } | null;
    } | null;
    verdict: { kind: VerdictKind; reason: string; source: EvidenceSource } | null;
  }>;
}
