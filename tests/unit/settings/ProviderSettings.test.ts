import {
  ApiKey,
  Endpoint,
  ProviderSettings,
  SampleCount,
  type ProviderSettingsProps,
} from "@/settings/domain/ProviderSettings";
import { DomainError } from "@/shared/domain/DomainError";

const props = (over: Partial<ProviderSettingsProps> = {}): ProviderSettingsProps => ({
  provider: "groq",
  apiKey: "gsk_secret123",
  model: "llama-70b",
  customEndpoint: "",
  sampleCount: 3,
  useKnowledgeBase: true,
  ...over,
});

describe("ProviderSettings (агрегат контексту Settings)", () => {
  it("кількість повторів обмежена 1..5", () => {
    expect(() => new SampleCount(0)).toThrow(DomainError);
    expect(() => new SampleCount(6)).toThrow(DomainError);
    expect(new SampleCount(5).value).toBe(5);
  });

  it("ключ ніколи не показується повністю", () => {
    expect(new ApiKey("gsk_secret123").masked()).toBe("gsk_…23");
    expect(new ApiKey("  ").masked()).toBe("(немає)");
  });

  it("адреса має бути коректним http(s) URL, кінцевий / прибирається", () => {
    expect(Endpoint.parse("https://openrouter.ai/api/v1/").url).toBe("https://openrouter.ai/api/v1");
    expect(() => Endpoint.parse("не адреса")).toThrow(DomainError);
    expect(() => Endpoint.parse("ftp://x.org")).toThrow(DomainError);
  });

  it("Groq без ключа не готовий", () => {
    expect(() => ProviderSettings.create(props({ apiKey: "" })).assertReady()).toThrow(/ключ/);
  });

  it("Ollama працює без ключа й має локальну адресу", () => {
    const s = ProviderSettings.create(props({ provider: "ollama", apiKey: "" }));
    expect(() => s.assertReady()).not.toThrow();
    expect(s.endpoint().url).toBe("http://localhost:11434/v1");
  });

  it("власний сервер вимагає адресу", () => {
    expect(() => ProviderSettings.create(props({ provider: "custom" })).endpoint()).toThrow(/адресу/);
    expect(
      ProviderSettings.create(
        props({ provider: "custom", customEndpoint: "http://127.0.0.1:8765/v1" }),
      ).endpoint().url,
    ).toBe("http://127.0.0.1:8765/v1");
  });

  it("без моделі можна отримати каталог, але не перевіряти", () => {
    const s = ProviderSettings.create(props({ model: "" }));
    expect(() => s.assertConnectable()).not.toThrow();
    expect(() => s.assertReady()).toThrow(/модель/);
  });

  it("невідомий постачальник відхиляється", () => {
    expect(() => ProviderSettings.create(props({ provider: "x" as never }))).toThrow(DomainError);
  });

  it("toProps → create дає ті самі налаштування", () => {
    const s = ProviderSettings.create(props());
    expect(ProviderSettings.create(s.toProps()).toProps()).toEqual(s.toProps());
    expect(ProviderSettings.defaults().provider).toBe("groq");
  });
});
