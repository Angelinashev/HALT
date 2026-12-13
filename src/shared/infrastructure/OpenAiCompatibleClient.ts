import { DomainError } from "../domain/DomainError";
import type { ProviderSettings } from "../../settings/domain/ProviderSettings";

export type FetchFn = typeof fetch;
export type SleepFn = (ms: number) => Promise<void>;

export interface ChatJsonRequest {
  system: string;
  user: string;
  temperature?: number;
}

/**
 * Anti-Corruption Layer до OpenAI-сумісних API (Groq, Gemini, Ollama, OpenRouter…).
 * Перекладає HTTP-коди, ліміти та «брудний» JSON моделей на зрозумілі доменні помилки.
 */
export class OpenAiCompatibleClient {
  constructor(
    private readonly fetchFn: FetchFn = (...args) => fetch(...args),
    private readonly sleep: SleepFn = (ms) => new Promise((r) => setTimeout(r, ms)),
    private readonly maxAttempts = 4,
  ) {}

  async chatJson<T = unknown>(settings: ProviderSettings, req: ChatJsonRequest): Promise<T> {
    settings.assertReady();
    const body: Record<string, unknown> = {
      model: settings.model,
      temperature: req.temperature ?? 0.2,
      messages: [
        { role: "system", content: req.system },
        { role: "user", content: req.user },
      ],
      response_format: { type: "json_object" },
    };

    for (let attempt = 1; attempt <= this.maxAttempts; attempt++) {
      const res = await this.fetchFn(`${settings.endpoint().url}/chat/completions`, {
        method: "POST",
        headers: this.headers(settings),
        body: JSON.stringify(body),
      });
      if (res.status === 429) {
        await this.sleep(2000 * attempt); // ліміт безкоштовного тарифу
        continue;
      }
      if (res.status === 400 && body.response_format) {
        delete body.response_format; // модель без JSON-режиму
        continue;
      }
      this.throwIfAuthError(res);
      if (!res.ok) throw new DomainError(`Помилка моделі ${res.status}: ${(await res.text()).slice(0, 200)}`);
      const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
      return parseJsonObject<T>(data.choices?.[0]?.message?.content ?? "");
    }
    throw new DomainError("Вичерпано ліміт запитів безкоштовного тарифу. Спробуйте за хвилину.");
  }

  async listModels(settings: ProviderSettings): Promise<string[]> {
    settings.assertConnectable();
    const res = await this.fetchFn(`${settings.endpoint().url}/models`, { headers: this.headers(settings) });
    this.throwIfAuthError(res);
    if (!res.ok) throw new DomainError(`Не вдалося отримати список моделей (${res.status}).`);
    const data = (await res.json()) as {
      data?: Array<{ id?: string; name?: string }>;
      models?: Array<{ id?: string; name?: string }>;
    };
    return (data.data ?? data.models ?? [])
      .map((m) => (m.id ?? m.name ?? "").replace(/^models\//, ""))
      .filter(Boolean)
      .sort();
  }

  private headers(settings: ProviderSettings): Record<string, string> {
    const h: Record<string, string> = { "Content-Type": "application/json" };
    if (!settings.apiKey.isEmpty) h.Authorization = `Bearer ${settings.apiKey.value}`;
    return h;
  }

  private throwIfAuthError(res: Response): void {
    if (res.status === 401 || res.status === 403)
      throw new DomainError("Ключ API не підходить (перевірте налаштування).");
  }
}

/** Моделі часто обгортають JSON у ```json … ``` або додають текст навколо. */
export function parseJsonObject<T>(text: string): T {
  const cleaned = text.replace(/```(?:json)?/g, "");
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end < start)
    throw new DomainError("Модель відповіла не у форматі JSON. Спробуйте іншу модель.");
  try {
    return JSON.parse(cleaned.slice(start, end + 1)) as T;
  } catch {
    throw new DomainError("Модель повернула пошкоджений JSON. Спробуйте ще раз або іншу модель.");
  }
}
