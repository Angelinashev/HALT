import type { DomainEvent } from "./DomainEvent";

/**
 * Корінь агрегату: єдина точка входу для змін усередині агрегату.
 * Накопичує доменні події, які application-шар публікує після збереження.
 */
export abstract class AggregateRoot<TId> {
  private pendingEvents: DomainEvent[] = [];

  protected constructor(public readonly id: TId) {}

  protected record(event: DomainEvent): void {
    this.pendingEvents.push(event);
  }

  /** Забирає накопичені події (після цього список порожній). */
  pullEvents(): DomainEvent[] {
    const events = this.pendingEvents;
    this.pendingEvents = [];
    return events;
  }
}
