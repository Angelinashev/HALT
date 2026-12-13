import { DomainError } from "../../shared/domain/DomainError";
import type { Evidence } from "./Evidence";
import type { Verdict } from "./Verdict";

export class ClaimId {
  constructor(readonly value: number) {
    if (!Number.isInteger(value) || value < 1)
      throw new DomainError("Ідентифікатор твердження має бути додатним цілим.");
  }
  equals(other: ClaimId): boolean {
    return this.value === other.value;
  }
}

export interface ClaimDraft {
  statement: string;
  quote?: string;
  question?: string;
  searchQuery?: string;
}

/**
 * Твердження з відповіді AI, яке можна перевірити. Сутність (Entity): має ідентичність у межах перевірки.
 * Змінюється лише через корінь агрегату FactCheck.
 */
export class Claim {
  private _evidence: Evidence | null = null;
  private _verdict: Verdict | null = null;

  private constructor(
    readonly id: ClaimId,
    readonly statement: string,
    /** Точний фрагмент відповіді, де це сказано (для підсвітки). */
    readonly quote: string,
    /** Питання, відповіддю на яке є цей факт (без підказки відповіді). */
    readonly question: string,
    readonly searchQuery: string,
  ) {}

  static create(id: number, draft: ClaimDraft): Claim {
    const statement = (draft.statement ?? "").trim();
    if (!statement) throw new DomainError("Твердження не може бути порожнім.");
    return new Claim(
      new ClaimId(id),
      statement,
      (draft.quote ?? "").trim(),
      (draft.question ?? "").trim() || statement,
      (draft.searchQuery ?? "").trim() || statement,
    );
  }

  get evidence(): Evidence | null {
    return this._evidence;
  }

  get verdict(): Verdict | null {
    return this._verdict;
  }

  /** @internal викликається лише агрегатом FactCheck */
  attachEvidence(evidence: Evidence): void {
    this._evidence = evidence;
  }

  /** @internal викликається лише агрегатом FactCheck */
  assignVerdict(verdict: Verdict): void {
    if (!this._evidence) throw new DomainError("Не можна винести вердикт без доказів.");
    this._verdict = verdict;
  }
}
