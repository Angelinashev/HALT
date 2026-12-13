import type { ProviderSettings } from "../domain/ProviderSettings";

/** Список моделей, доступних у постачальника. */
export interface ModelCatalog {
  listModels(settings: ProviderSettings): Promise<string[]>;
}

/** Пробний запит до моделі. */
export interface ConnectionProbe {
  probe(settings: ProviderSettings): Promise<void>;
}
