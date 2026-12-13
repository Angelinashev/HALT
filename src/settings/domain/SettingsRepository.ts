import type { ProviderSettings } from "./ProviderSettings";

export interface SettingsRepository {
  load(): Promise<ProviderSettings>;
  save(settings: ProviderSettings): Promise<void>;
}
