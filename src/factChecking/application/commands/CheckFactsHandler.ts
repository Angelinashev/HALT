import type { EventBus } from "../../../shared/application/EventBus";
import { Evidence, type KnowledgeExcerpt } from "../../domain/Evidence";
import { FactCheck, FactCheckId } from "../../domain/FactCheck";
import type { FactCheckRepository } from "../../domain/FactCheckRepository";
import { VerdictPolicy } from "../../domain/services/VerdictPolicy";
import type {
  CheckOptionsProvider,
  ClaimExtractor,
  IndependentAnswerer,
  Judge,
  KnowledgeSource,
} from "../ports";

/** Команда (запис у CQRS): перевірити відповідь AI. */
export interface CheckFactsCommand {
  /** Ідентифікатор, згенерований клієнтом: дозволяє підписатися на події ще до старту. */
  factCheckId?: string;
  question: string;
  answer: string;
}

export interface CheckFactsDeps {
  extractor: ClaimExtractor;
  answerer: IndependentAnswerer;
  knowledge: KnowledgeSource;
  judge: Judge;
  repository: FactCheckRepository;
  events: EventBus;
  options: CheckOptionsProvider;
  policy?: VerdictPolicy;
}

/** Абстенція для спроб, де модель не відповіла на конкретне питання. */
const NO_ANSWER = "не знаю";

/**
 * Обробник команди. Оркеструє сценарій, але бізнес-рішення приймає агрегат FactCheck
 * та доменна політика VerdictPolicy.
 */
export class CheckFactsHandler {
  private readonly policy: VerdictPolicy;

  constructor(private readonly deps: CheckFactsDeps) {
    this.policy = deps.policy ?? new VerdictPolicy();
  }

  async execute(cmd: CheckFactsCommand): Promise<FactCheckId> {
    const check = FactCheck.start({
      id: cmd.factCheckId ? new FactCheckId(cmd.factCheckId) : undefined,
      question: cmd.question,
      answer: cmd.answer,
    });
    await this.persist(check);

    try {
      const options = await this.deps.options();

      // 1. Твердження
      const extraction = await this.deps.extractor.extract(check.question, check.answer);
      check.recordClaims(extraction.claims, extraction.language);
      await this.persist(check);
      if (check.isFinished) return check.id;

      // 2. Докази: повторні незалежні відповіді + джерело знань (паралельно)
      const questions = check.claims.map((c) => ({ id: c.id.value, text: c.question }));
      const [attempts, excerpts] = await Promise.all([
        Promise.allSettled(
          Array.from({ length: options.sampleCount }, () => this.deps.answerer.answer(questions)),
        ),
        this.lookupKnowledge(check, options.useKnowledgeBase),
      ]);
      const answered = attempts.flatMap((a) => (a.status === "fulfilled" ? [a.value] : []));

      check.attachEvidence(
        new Map(
          check.claims.map((c, i) => [
            c.id.value,
            Evidence.of(
              answered.map((m) => m.get(c.id.value) ?? NO_ANSWER),
              excerpts[i] ?? null,
            ),
          ]),
        ),
      );
      await this.persist(check);

      // 3. Вердикт
      const raw = await this.deps.judge.judge(
        check.claims.map((c) => ({
          id: c.id.value,
          statement: c.statement,
          independentAnswers: c.evidence!.independentAnswers,
          knowledgeText: c.evidence!.knowledge?.text ?? null,
        })),
      );
      check.judge(raw, this.policy);
      await this.persist(check);
      return check.id;
    } catch (error) {
      if (!check.isFinished) {
        check.fail(error instanceof Error ? error.message : String(error));
        await this.persist(check);
      }
      throw error;
    }
  }

  private async lookupKnowledge(check: FactCheck, enabled: boolean): Promise<Array<KnowledgeExcerpt | null>> {
    if (!enabled) return check.claims.map(() => null);
    return Promise.all(
      check.claims.map((c) => this.deps.knowledge.lookup(c.searchQuery, check.language).catch(() => null)),
    );
  }

  private async persist(check: FactCheck): Promise<void> {
    await this.deps.repository.save(check);
    this.deps.events.publish(check.pullEvents());
  }
}
