/**
 * Доменний сервіс: наскільки узгоджені між собою незалежні відповіді моделі.
 * Якщо модель знає факт, вона щоразу відповідає однаково. Якщо вгадує, відповіді розходяться.
 */
export class ConsistencyAnalyzer {
  private static readonly ABSTAIN = /^(не знаю|невідомо|i don'?t know|unknown|n\/a|—|-)?$/i;

  constructor(private readonly similarityThreshold = 0.75) {}

  normalize(text: string): string {
    return text
      .toLowerCase()
      .replace(/[\p{P}\p{S}]+/gu, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  isAbstention(answer: string): boolean {
    return ConsistencyAnalyzer.ABSTAIN.test(this.normalize(answer));
  }

  /** Схожість двох відповідей від 0 до 1: Левенштейн + вкладеність («1898» ⊂ «у 1898 році»). */
  similarity(a: string, b: string): number {
    const x = this.normalize(a);
    const y = this.normalize(b);
    if (!x || !y) return 0;
    if (x === y) return 1;
    const [short, long] = x.length <= y.length ? [x, y] : [y, x];
    if (short.length >= 3 && long.includes(short)) return 1;
    return 1 - levenshtein(x, y) / Math.max(x.length, y.length);
  }

  /**
   * Частка відповідей, що збігаються з найпопулярнішою.
   * Відмова («не знаю») не збігається ні з чим.
   */
  agreement(answers: readonly string[]): number {
    if (answers.length === 0) return 0;
    let best = 0;
    for (const a of answers) {
      if (this.isAbstention(a)) continue;
      const cluster = answers.filter(
        (b) => !this.isAbstention(b) && this.similarity(a, b) >= this.similarityThreshold,
      ).length;
      best = Math.max(best, cluster);
    }
    return best / answers.length;
  }
}

function levenshtein(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + cost);
    }
    prev = cur;
  }
  return prev[b.length]!;
}
