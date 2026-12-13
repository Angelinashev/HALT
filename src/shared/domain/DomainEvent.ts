/** Факт, що вже стався в домені. Назви — у минулому часі. */
export interface DomainEvent {
  readonly type: string;
  readonly aggregateId: string;
  readonly occurredAt: Date;
}
