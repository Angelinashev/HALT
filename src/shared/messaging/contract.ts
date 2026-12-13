import type { FactCheckReport } from "../../factChecking/application/queries/FactCheckReport";

/**
 * Опублікована мова (Published Language) між сторінкою (content script) і фоновим сервісом.
 * Сторінка не знає про агрегати — лише про ці повідомлення та DTO звіту.
 */
export const CHECK_PORT = "ai-detective/check";

export interface CheckRequestMessage {
  question: string;
  answer: string;
}

export type CheckPortMessage =
  | { type: "progress"; text: string }
  | { type: "result"; report: FactCheckReport }
  | { type: "error"; message: string };
