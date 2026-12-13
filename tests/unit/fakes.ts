import type {
  ClaimExtraction,
  ClaimExtractor,
  IndependentAnswerer,
  Judge,
  JudgeInput,
  KnowledgeSource,
} from "@/factChecking/application/ports";
import { KnowledgeExcerpt } from "@/factChecking/domain/Evidence";
import { Verdict } from "@/factChecking/domain/Verdict";

/** Тестові дублери портів (fakes): без мережі й LLM. */
export class FakeExtractor implements ClaimExtractor {
  calls = 0;
  constructor(public result: ClaimExtraction | Error) {}
  async extract(): Promise<ClaimExtraction> {
    this.calls++;
    if (this.result instanceof Error) throw this.result;
    return this.result;
  }
}

export class FakeAnswerer implements IndependentAnswerer {
  private i = 0;
  received: Array<ReadonlyArray<{ id: number; text: string }>> = [];
  constructor(private readonly attempts: Array<Record<number, string> | Error>) {}
  async answer(questions: ReadonlyArray<{ id: number; text: string }>): Promise<Map<number, string>> {
    this.received.push(questions);
    const a = this.attempts[this.i++ % this.attempts.length]!;
    if (a instanceof Error) throw a;
    return new Map(Object.entries(a).map(([k, v]) => [Number(k), v]));
  }
}

export class FakeKnowledge implements KnowledgeSource {
  queries: string[] = [];
  constructor(private readonly texts: Record<string, string> = {}) {}
  async lookup(query: string): Promise<KnowledgeExcerpt | null> {
    this.queries.push(query);
    const text = this.texts[query];
    return text ? new KnowledgeExcerpt(query, `https://uk.wikipedia.org/wiki/${query}`, text) : null;
  }
}

export class FakeJudge implements Judge {
  inputs: readonly JudgeInput[] = [];
  constructor(private readonly verdicts: Record<number, [string, string, string]>) {}
  async judge(items: readonly JudgeInput[]): Promise<Map<number, Verdict>> {
    this.inputs = items;
    return new Map(
      Object.entries(this.verdicts).map(([k, [kind, reason, source]]) => [
        Number(k),
        Verdict.of(kind, reason, source),
      ]),
    );
  }
}
