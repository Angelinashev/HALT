/** Вердикт щодо одного твердження. Value Object: незмінний, порівнюється за значенням. */
export type VerdictKind = "supported" | "contradicted" | "uncertain";

/** На чому ґрунтується вердикт: зовнішнє джерело знань, узгодженість відповідей моделі або нічого. */
export type EvidenceSource = "knowledge" | "consistency" | "none";

const KINDS: readonly VerdictKind[] = ["supported", "contradicted", "uncertain"];

export class Verdict {
  private constructor(
    readonly kind: VerdictKind,
    readonly reason: string,
    readonly source: EvidenceSource,
  ) {
    Object.freeze(this);
  }

  /** Фабрика з «сирих» значень: невідомий вердикт стає uncertain, а "wikipedia" — це knowledge. */
  static of(kind: string, reason = "", source = "none"): Verdict {
    const k = (KINDS as readonly string[]).includes(kind) ? (kind as VerdictKind) : "uncertain";
    return new Verdict(k, reason.trim(), Verdict.normalizeSource(source));
  }

  static uncertain(reason: string, source: EvidenceSource = "none"): Verdict {
    return new Verdict("uncertain", reason, source);
  }

  private static normalizeSource(source: string): EvidenceSource {
    if (source === "knowledge" || source === "wikipedia") return "knowledge";
    if (source === "consistency") return "consistency";
    return "none";
  }

  withSource(source: EvidenceSource): Verdict {
    return new Verdict(this.kind, this.reason, source);
  }

  equals(other: Verdict): boolean {
    return this.kind === other.kind && this.reason === other.reason && this.source === other.source;
  }
}
