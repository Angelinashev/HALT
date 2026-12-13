import type { DomainEvent } from "../domain/DomainEvent";

export type EventHandler = (event: DomainEvent) => void;

/** Проста in-process шина подій (патерн Observer). */
export class EventBus {
  private readonly handlers = new Set<EventHandler>();

  /** Повертає функцію відписки. */
  subscribe(handler: EventHandler): () => void {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }

  publish(events: readonly DomainEvent[]): void {
    for (const event of events) {
      for (const handler of this.handlers) {
        try {
          handler(event);
        } catch (error) {
          console.error("EventBus handler failed", error);
        }
      }
    }
  }
}
