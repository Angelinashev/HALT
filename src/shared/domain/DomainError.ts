/** Порушення бізнес-правила (інваріанта). Повідомлення показується користувачу, тому українською. */
export class DomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DomainError";
  }
}
