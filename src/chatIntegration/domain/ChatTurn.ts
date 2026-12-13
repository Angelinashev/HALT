import { DomainError } from "../../shared/domain/DomainError";

/**
 * Пара «питання користувача → відповідь AI» з чату. Value Object контексту ChatIntegration.
 * Це «опублікована мова», якою чат-інтеграція спілкується з контекстом FactChecking.
 */
export class ChatTurn {
  readonly question: string;
  readonly answer: string;

  constructor(question: string, answer: string) {
    this.question = (question ?? "").trim();
    this.answer = (answer ?? "").trim();
    if (!this.answer) throw new DomainError("Порожня відповідь, нема чого перевіряти.");
    Object.freeze(this);
  }
}
