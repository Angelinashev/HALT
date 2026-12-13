import { ProviderSettings } from "@/settings/domain/ProviderSettings";
import {
  ChromeStorageSettingsRepository,
  LlmProviderGateway,
} from "@/settings/infrastructure/SettingsInfrastructure";
import type { OpenAiCompatibleClient } from "@/shared/infrastructure/OpenAiCompatibleClient";

const area = (initial: Record<string, unknown> = {}) => {
  let data = { ...initial };
  return {
    get: async () => ({ ...data }),
    set: async (items: Record<string, unknown>) => {
      data = { ...data, ...items };
    },
  } as unknown as chrome.storage.StorageArea;
};

describe("ChromeStorageSettingsRepository", () => {
  it("порожнє сховище → налаштування за замовчуванням", async () => {
    expect((await new ChromeStorageSettingsRepository(area()).load()).toProps()).toEqual(
      ProviderSettings.defaults().toProps(),
    );
  });

  it("зберігає й читає (сумісно з форматом версії 0.1)", async () => {
    const repo = new ChromeStorageSettingsRepository(
      area({ provider: "ollama", model: "qwen2.5:7b", samples: 5, useWiki: false }),
    );
    const loaded = await repo.load();
    expect(loaded.toProps()).toMatchObject({
      provider: "ollama",
      model: "qwen2.5:7b",
      sampleCount: 5,
      useKnowledgeBase: false,
    });
    await repo.save(ProviderSettings.create({ ...loaded.toProps(), sampleCount: 2 }));
    expect((await repo.load()).sampleCount.value).toBe(2);
  });

  it("пошкоджені дані не ламають розширення", async () => {
    const repo = new ChromeStorageSettingsRepository(area({ provider: "groq", samples: 99 }));
    expect((await repo.load()).sampleCount.value).toBe(3);
  });
});

describe("LlmProviderGateway", () => {
  it("делегує каталог і пробний запит клієнту", async () => {
    const client = {
      listModels: vi.fn().mockResolvedValue(["m"]),
      chatJson: vi.fn().mockResolvedValue({ ok: true }),
    };
    const gw = new LlmProviderGateway(client as unknown as OpenAiCompatibleClient);
    expect(await gw.listModels(ProviderSettings.defaults())).toEqual(["m"]);
    await gw.probe(ProviderSettings.defaults());
    expect(client.chatJson).toHaveBeenCalledOnce();
  });
});
