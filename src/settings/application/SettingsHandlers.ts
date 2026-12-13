import { ProviderSettings, type ProviderSettingsProps } from "../domain/ProviderSettings";
import type { SettingsRepository } from "../domain/SettingsRepository";
import type { ConnectionProbe, ModelCatalog } from "./ports";

/** Запит: поточні налаштування. */
export class GetSettingsHandler {
  constructor(private readonly repository: SettingsRepository) {}
  async execute(): Promise<ProviderSettingsProps> {
    return (await this.repository.load()).toProps();
  }
}

/** Команда: зберегти налаштування (валідація — у домені). */
export class SaveSettingsHandler {
  constructor(private readonly repository: SettingsRepository) {}
  async execute(cmd: ProviderSettingsProps): Promise<void> {
    await this.repository.save(ProviderSettings.create(cmd));
  }
}

/** Запит: список моделей постачальника. */
export class ListModelsHandler {
  constructor(
    private readonly repository: SettingsRepository,
    private readonly catalog: ModelCatalog,
  ) {}
  async execute(): Promise<string[]> {
    const settings = await this.repository.load();
    settings.assertConnectable();
    return this.catalog.listModels(settings);
  }
}

/** Команда: перевірити з'єднання з обраною моделлю. */
export class TestConnectionHandler {
  constructor(
    private readonly repository: SettingsRepository,
    private readonly probe: ConnectionProbe,
  ) {}
  async execute(): Promise<void> {
    const settings = await this.repository.load();
    settings.assertReady();
    await this.probe.probe(settings);
  }
}
