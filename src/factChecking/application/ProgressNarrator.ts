import type { DomainEvent } from "../../shared/domain/DomainEvent";
import type { FactCheckEvent } from "../domain/events";

/** Перекладає доменні події на зрозумілі людині повідомлення про хід перевірки. */
export function narrate(event: DomainEvent): string | null {
  const e = event as FactCheckEvent;
  switch (e.type) {
    case "FactCheckStarted":
      return "Виділяю факти з відповіді…";
    case "ClaimsExtracted":
      return `Знайдено фактів: ${e.claimCount}. Перепитую модель і шукаю у Вікіпедії…`;
    case "EvidenceCollected":
      return "Звіряю докази…";
    default:
      return null;
  }
}
