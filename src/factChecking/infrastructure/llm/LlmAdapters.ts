import type { OpenAiCompatibleClient } from "../../../shared/infrastructure/OpenAiCompatibleClient";
import type { ProviderSettings } from "../../../settings/domain/ProviderSettings";
import type { ClaimDraft } from "../../domain/Claim";
import { Verdict } from "../../domain/Verdict";
import type {
  ClaimExtraction,
  ClaimExtractor,
  IndependentAnswerer,
  Judge,
  JudgeInput,
} from "../../application/ports";
import { ANSWER_PROMPT, EXTRACT_PROMPT, JUDGE_PROMPT } from "./prompts";

type SettingsProvider = () => Promise<ProviderSettings>;

/** Адаптер порту ClaimExtractor поверх LLM. */
export class LlmClaimExtractor implements ClaimExtractor {
  constructor(
    private readonly client: OpenAiCompatibleClient,
    private readonly settings: SettingsProvider,
  ) {}

  async extract(question: string, answer: string): Promise<ClaimExtraction> {
    const raw = await this.client.chatJson<{ lang?: string; claims?: Array<Record<string, unknown>> }>(
      await this.settings(),
      {
        system: EXTRACT_PROMPT,
        user: `ПИТАННЯ КОРИСТУВАЧА:\n${question || "(невідоме)"}\n\nВІДПОВІДЬ AI:\n${answer}`,
      },
    );
    const claims: ClaimDraft[] = (raw.claims ?? []).map((c) => ({
      statement: String(c.claim ?? ""),
      quote: String(c.quote ?? ""),
      question: String(c.question ?? ""),
      searchQuery: String(c.search ?? ""),
    }));
    return { language: String(raw.lang ?? "uk"), claims };
  }
}

/** Адаптер порту IndependentAnswerer: питання без відповіді AI, висока температура. */
export class LlmIndependentAnswerer implements IndependentAnswerer {
  constructor(
    private readonly client: OpenAiCompatibleClient,
    private readonly settings: SettingsProvider,
  ) {}

  async answer(questions: ReadonlyArray<{ id: number; text: string }>): Promise<Map<number, string>> {
    const raw = await this.client.chatJson<{ answers?: Array<{ id?: number; answer?: unknown }> }>(
      await this.settings(),
      {
        system: ANSWER_PROMPT,
        user: questions.map((q) => `${q.id}. ${q.text}`).join("\n"),
        temperature: 1.0,
      },
    );
    const result = new Map<number, string>();
    (raw.answers ?? []).forEach((a, i) => result.set(Number(a.id ?? i + 1), String(a.answer ?? "")));
    return result;
  }
}

/** Адаптер порту Judge. */
export class LlmJudge implements Judge {
  constructor(
    private readonly client: OpenAiCompatibleClient,
    private readonly settings: SettingsProvider,
  ) {}

  async judge(items: readonly JudgeInput[]): Promise<Map<number, Verdict>> {
    const payload = items.map((i) => ({
      id: i.id,
      claim: i.statement,
      independent_answers: i.independentAnswers,
      wikipedia: i.knowledgeText ?? "—",
    }));
    const raw = await this.client.chatJson<{
      results?: Array<{ id?: number; verdict?: string; reason?: string; source?: string }>;
    }>(await this.settings(), { system: JUDGE_PROMPT, user: JSON.stringify(payload) });
    const result = new Map<number, Verdict>();
    for (const r of raw.results ?? []) {
      if (r.id === undefined) continue;
      result.set(
        Number(r.id),
        Verdict.of(String(r.verdict ?? ""), String(r.reason ?? ""), String(r.source ?? "none")),
      );
    }
    return result;
  }
}
