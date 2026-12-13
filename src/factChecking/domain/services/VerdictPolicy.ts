import type { Evidence } from "../Evidence";
import { Verdict } from "../Verdict";
import { ConsistencyAnalyzer } from "./ConsistencyAnalyzer";

/**
 * Доменна політика: остаточний вердикт не може бути впевненішим за докази.
 *
 * Перевіряльник (LLM) теж може галюцинувати, тому його «сирий» вердикт звіряється з фактами:
 *  1. «Не впевнений» приймається завжди.
 *  2. Вердикт із посиланням на джерело знань приймається, лише якщо уривок справді є.
 *  3. Інакше вердикт тримається лише на узгодженості моделі. Якщо незалежні відповіді
 *     збігаються рідше, ніж у minAgreement випадків, то це вгадування → uncertain.
 */
export class VerdictPolicy {
  constructor(
    private readonly analyzer = new ConsistencyAnalyzer(),
    readonly minAgreement = 2 / 3,
  ) {}

  reconcile(raw: Verdict, evidence: Evidence | null): Verdict {
    if (raw.kind === "uncertain") return raw;
    if (raw.source === "knowledge" && evidence?.hasKnowledge) return raw;

    const agreement = evidence ? this.analyzer.agreement(evidence.independentAnswers) : 0;
    if (agreement + 1e-9 >= this.minAgreement) return raw.withSource("consistency");

    return Verdict.uncertain(
      `Незалежні відповіді моделі розходяться (збіг ${Math.round(agreement * 100)}%), тож модель, ймовірно, вгадує.`,
      "consistency",
    );
  }
}
