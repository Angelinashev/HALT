import {
  GetSettingsHandler,
  ListModelsHandler,
  SaveSettingsHandler,
  TestConnectionHandler,
} from "@/settings/application/SettingsHandlers";
import { ProviderSettings } from "@/settings/domain/ProviderSettings";
import type { SettingsRepository } from "@/settings/domain/SettingsRepository";
import { DomainError } from "@/shared/domain/DomainError";

class MemorySettings implements SettingsRepository {
  value = ProviderSettings.defaults();
  async load() {
    return this.value;
  }
  async save(s: ProviderSettings) {
    this.value = s;
  }
}

describe("Settings: команди та запити", () => {
  it("збереження валідується доменом", async () => {
    const repo = new MemorySettings();
    await expect(
      new SaveSettingsHandler(repo).execute({ ...ProviderSettings.defaults().toProps(), sampleCount: 9 }),
    ).rejects.toThrow(DomainError);
    await new SaveSettingsHandler(repo).execute({
      ...ProviderSettings.defaults().toProps(),
      model: "m1",
      apiKey: "k",
    });
    expect((await new GetSettingsHandler(repo).execute()).model).toBe("m1");
  });

  it("список моделей вимагає ключ, але не модель", async () => {
    const repo = new MemorySettings();
    const catalog = { listModels: vi.fn().mockResolvedValue(["a", "b"]) };
    await expect(new ListModelsHandler(repo, catalog).execute()).rejects.toThrow(/ключ/);
    repo.value = ProviderSettings.create({ ...repo.value.toProps(), apiKey: "k" });
    expect(await new ListModelsHandler(repo, catalog).execute()).toEqual(["a", "b"]);
  });

  it("тест з'єднання вимагає обрану модель", async () => {
    const repo = new MemorySettings();
    repo.value = ProviderSettings.create({ ...repo.value.toProps(), apiKey: "k" });
    const probe = { probe: vi.fn().mockResolvedValue(undefined) };
    await expect(new TestConnectionHandler(repo, probe).execute()).rejects.toThrow(/модель/);
    repo.value = ProviderSettings.create({ ...repo.value.toProps(), model: "m" });
    await new TestConnectionHandler(repo, probe).execute();
    expect(probe.probe).toHaveBeenCalledOnce();
  });
});
