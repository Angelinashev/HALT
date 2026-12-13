import type { ClaimDraft } from "../domain/Claim";
import type { KnowledgeExcerpt } from "../domain/Evidence";
import type { Verdict } from "../domain/Verdict";

/**
 * Порти (гексагональна архітектура): що application-шару потрібно від зовнішнього світу.
 * Реалізації (адаптери) живуть в infrastructure і можуть бути замінені фейками в тестах.
 */

export interface ClaimExtraction {
  language: string;
  claims: ClaimDraft[];
}

/** Виділяє перевірювані твердження з відповіді AI. */
export interface ClaimExtractor {
  extract(question: string, answer: string): Promise<ClaimExtraction>;
}

/** Незалежно (не бачачи відповіді) відповідає на питання про факти. Один виклик = одна «спроба». */
export interface IndependentAnswerer {
  answer(questions: ReadonlyArray<{ id: number; text: string }>): Promise<Map<number, string>>;
}

/** Зовнішнє джерело знань (Вікіпедія тощо). */
export interface KnowledgeSource {
  lookup(query: string, language: string): Promise<KnowledgeExcerpt | null>;
}

export interface JudgeInput {
  id: number;
  statement: string;
  independentAnswers: readonly string[];
  knowledgeText: string | null;
}

/** Виносить «сирий» вердикт, який потім перевіряє доменна VerdictPolicy. */
export interface Judge {
  judge(items: readonly JudgeInput[]): Promise<Map<number, Verdict>>;
}

export interface CheckOptions {
  sampleCount: number;
  useKnowledgeBase: boolean;
}

/** Звідки брати параметри перевірки (кидає DomainError, якщо налаштування неповні). */
export type CheckOptionsProvider = () => Promise<CheckOptions>;
