import type { OpenAiCompatibleClient } from "../../shared/infrastructure/OpenAiCompatibleClient";
import { ProviderSettings, type ProviderKind } from "../domain/ProviderSettings";
import type { SettingsRepository } from "../domain/SettingsRepository";
import type { ConnectionProbe, ModelCatalog } from "../application/ports";

interface StoredSettings {
  provider?: ProviderKind;
  apiKey?: string;
  model?: string;
  baseUrl?: string;
  samples?: number;
  useWiki?: boolean;
}

/** Налаштування в chrome.storage.local (лише в браузері користувача). */
export class ChromeStorageSettingsRepository implements SettingsRepository {
  constructor(private readonly area: chrome.storage.StorageArea = chrome.storage.local) {}

  async load(): Promise<ProviderSettings> {
    const s = (await this.area.get(null)) as StoredSettings;
    if (!s.provider) return ProviderSettings.defaults();
    try {
      return ProviderSettings.create({
        provider: s.provider,
        apiKey: s.apiKey ?? "",
        model: s.model ?? "",
        customEndpoint: s.baseUrl ?? "",
        sampleCount: s.samples ?? 3,
        useKnowledgeBase: s.useWiki ?? true,
      });
    } catch {
      return ProviderSettings.defaults(); // пошкоджені дані не мають ламати розширення
    }
  }

  async save(settings: ProviderSettings): Promise<void> {
    const p = settings.toProps();
    const stored: StoredSettings = {
      provider: p.provider,
      apiKey: p.apiKey,
      model: p.model,
      baseUrl: p.customEndpoint,
      samples: p.sampleCount,
      useWiki: p.useKnowledgeBase,
    };
    await this.area.set(stored);
  }
}

/** Адаптери портів ModelCatalog і ConnectionProbe поверх OpenAI-сумісного клієнта. */
export class LlmProviderGateway implements ModelCatalog, ConnectionProbe {
  constructor(private readonly client: OpenAiCompatibleClient) {}

  listModels(settings: ProviderSettings): Promise<string[]> {
    return this.client.listModels(settings);
  }

  async probe(settings: ProviderSettings): Promise<void> {
    await this.client.chatJson(settings, {
      system: "Ти тестова перевірка.",
      user: 'Поверни JSON {"ok":true}',
    });
  }
}
