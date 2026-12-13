/** Уривок із зовнішнього джерела знань (наприклад, Вікіпедії). Value Object. */
export class KnowledgeExcerpt {
  constructor(
    readonly title: string,
    readonly url: string,
    readonly text: string,
  ) {
    Object.freeze(this);
  }
}

/**
 * Докази для одного твердження: незалежні відповіді моделі на питання про факт
 * та (опційно) уривок із джерела знань. Value Object.
 */
export class Evidence {
  private constructor(
    readonly independentAnswers: readonly string[],
    readonly knowledge: KnowledgeExcerpt | null,
  ) {
    Object.freeze(this);
  }

  static of(independentAnswers: readonly string[], knowledge: KnowledgeExcerpt | null = null): Evidence {
    return new Evidence(Object.freeze(independentAnswers.map((a) => a.trim())), knowledge);
  }

  get hasKnowledge(): boolean {
    return this.knowledge !== null && this.knowledge.text.trim().length > 0;
  }
}
