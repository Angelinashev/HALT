import { DomainError } from "../../shared/domain/DomainError";

export type ProviderKind = "groq" | "gemini" | "ollama" | "custom";

interface ProviderPreset {
  label: string;
  endpoint: string | null;
  requiresKey: boolean;
}

/** Відомі постачальники моделей з OpenAI-сумісним API. */
export const PROVIDER_PRESETS: Readonly<Record<ProviderKind, ProviderPreset>> = {
  groq: { label: "Groq", endpoint: "https://api.groq.com/openai/v1", requiresKey: true },
  gemini: {
    label: "Google Gemini",
    endpoint: "https://generativelanguage.googleapis.com/v1beta/openai",
    requiresKey: true,
  },
  ollama: { label: "Ollama (локально)", endpoint: "http://localhost:11434/v1", requiresKey: false },
  custom: { label: "Інший сервер", endpoint: null, requiresKey: false },
};

export class Endpoint {
  private constructor(readonly url: string) {}

  static parse(raw: string): Endpoint {
    const trimmed = raw.trim().replace(/\/+$/, "");
    let url: URL;
    try {
      url = new URL(trimmed);
    } catch {
      throw new DomainError("Адреса сервера має бути повним URL, наприклад https://openrouter.ai/api/v1.");
    }
    if (url.protocol !== "https:" && url.protocol !== "http:")
      throw new DomainError("Підтримуються лише адреси http(s).");
    return new Endpoint(trimmed);
  }
}

export class ApiKey {
  readonly value: string;
  constructor(raw: string) {
    this.value = (raw ?? "").trim();
  }
  get isEmpty(): boolean {
    return this.value.length === 0;
  }
  /** Для логів і UI: ключ ніколи не показується повністю. */
  masked(): string {
    return this.isEmpty ? "(немає)" : `${this.value.slice(0, 4)}…${this.value.slice(-2)}`;
  }
}

export class SampleCount {
  static readonly MIN = 1;
  static readonly MAX = 5;
  constructor(readonly value: number) {
    if (!Number.isInteger(value) || value < SampleCount.MIN || value > SampleCount.MAX) {
      throw new DomainError(
        `Кількість повторних запитів має бути від ${SampleCount.MIN} до ${SampleCount.MAX}.`,
      );
    }
  }
}

export interface ProviderSettingsProps {
  provider: ProviderKind;
  apiKey: string;
  model: string;
  customEndpoint: string;
  sampleCount: number;
  useKnowledgeBase: boolean;
}

/** Налаштування перевіряльника. Агрегат контексту Settings. */
export class ProviderSettings {
  private constructor(
    readonly provider: ProviderKind,
    readonly apiKey: ApiKey,
    readonly model: string,
    readonly customEndpoint: Endpoint | null,
    readonly sampleCount: SampleCount,
    readonly useKnowledgeBase: boolean,
  ) {}

  static defaults(): ProviderSettings {
    return new ProviderSettings("groq", new ApiKey(""), "", null, new SampleCount(3), true);
  }

  static create(p: ProviderSettingsProps): ProviderSettings {
    if (!(p.provider in PROVIDER_PRESETS)) throw new DomainError(`Невідомий постачальник: ${p.provider}.`);
    const endpoint = p.customEndpoint?.trim() ? Endpoint.parse(p.customEndpoint) : null;
    return new ProviderSettings(
      p.provider,
      new ApiKey(p.apiKey),
      (p.model ?? "").trim(),
      endpoint,
      new SampleCount(Number(p.sampleCount)),
      Boolean(p.useKnowledgeBase),
    );
  }

  get preset(): ProviderPreset {
    return PROVIDER_PRESETS[this.provider];
  }

  /** Адреса API: пресет постачальника або власна. */
  endpoint(): Endpoint {
    if (this.provider === "custom") {
      if (!this.customEndpoint) throw new DomainError("Вкажіть адресу сервера моделі в налаштуваннях.");
      return this.customEndpoint;
    }
    return Endpoint.parse(this.preset.endpoint!);
  }

  /** Чи достатньо налаштувань для каталогу моделей (без обраної моделі). */
  assertConnectable(): void {
    this.endpoint();
    if (this.preset.requiresKey && this.apiKey.isEmpty) {
      throw new DomainError(`Для ${this.preset.label} потрібен ключ API (налаштування розширення).`);
    }
  }

  /** Чи можна запускати перевірку. */
  assertReady(): void {
    this.assertConnectable();
    if (!this.model) throw new DomainError("Оберіть модель у налаштуваннях розширення.");
  }

  toProps(): ProviderSettingsProps {
    return {
      provider: this.provider,
      apiKey: this.apiKey.value,
      model: this.model,
      customEndpoint: this.customEndpoint?.url ?? "",
      sampleCount: this.sampleCount.value,
      useKnowledgeBase: this.useKnowledgeBase,
    };
  }
}
