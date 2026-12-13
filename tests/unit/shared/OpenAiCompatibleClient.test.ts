import { OpenAiCompatibleClient, parseJsonObject } from "@/shared/infrastructure/OpenAiCompatibleClient";
import { ProviderSettings } from "@/settings/domain/ProviderSettings";
import { DomainError } from "@/shared/domain/DomainError";

const settings = ProviderSettings.create({
  provider: "custom",
  apiKey: "key",
  model: "m",
  customEndpoint: "http://llm.test/v1",
  sampleCount: 3,
  useKnowledgeBase: true,
});
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const completion = (content: string) => json({ choices: [{ message: { content } }] });

describe("OpenAiCompatibleClient (Anti-Corruption Layer)", () => {
  it("витягує JSON із markdown-обгортки й надсилає ключ", async () => {
    const fetchFn = vi.fn().mockResolvedValue(completion('Ось:\n```json\n{"ok":true}\n```'));
    const client = new OpenAiCompatibleClient(fetchFn);
    expect(await client.chatJson(settings, { system: "s", user: "u" })).toEqual({ ok: true });
    const [url, init] = fetchFn.mock.calls[0]!;
    expect(url).toBe("http://llm.test/v1/chat/completions");
    expect(init.headers.Authorization).toBe("Bearer key");
    expect(JSON.parse(init.body).response_format).toEqual({ type: "json_object" });
  });

  it("на 429 чекає й повторює запит", async () => {
    const sleep = vi.fn().mockResolvedValue(undefined);
    const fetchFn = vi.fn().mockResolvedValueOnce(json({}, 429)).mockResolvedValueOnce(completion('{"a":1}'));
    expect(
      await new OpenAiCompatibleClient(fetchFn, sleep).chatJson(settings, { system: "", user: "" }),
    ).toEqual({ a: 1 });
    expect(sleep).toHaveBeenCalledWith(2000);
  });

  it("постійні 429 → зрозуміла помилка про ліміт", async () => {
    const fetchFn = vi.fn().mockImplementation(async () => json({}, 429));
    await expect(
      new OpenAiCompatibleClient(fetchFn, async () => {}, 3).chatJson(settings, { system: "", user: "" }),
    ).rejects.toThrow(/ліміт/);
  });

  it("на 400 прибирає JSON-режим (модель його не підтримує)", async () => {
    const fetchFn = vi.fn().mockResolvedValueOnce(json({}, 400)).mockResolvedValueOnce(completion('{"b":2}'));
    await new OpenAiCompatibleClient(fetchFn).chatJson(settings, { system: "", user: "" });
    expect(JSON.parse(fetchFn.mock.calls[1]![1].body).response_format).toBeUndefined();
  });

  it("401 → повідомлення про ключ; 500 → код помилки", async () => {
    await expect(
      new OpenAiCompatibleClient(vi.fn().mockResolvedValue(json({}, 401))).chatJson(settings, {
        system: "",
        user: "",
      }),
    ).rejects.toThrow(/Ключ API/);
    await expect(
      new OpenAiCompatibleClient(vi.fn().mockResolvedValue(new Response("boom", { status: 500 }))).chatJson(
        settings,
        { system: "", user: "" },
      ),
    ).rejects.toThrow(/500/);
  });

  it("список моделей: прибирає префікс models/ і сортує", async () => {
    const fetchFn = vi.fn().mockResolvedValue(json({ data: [{ id: "models/zeta" }, { id: "alpha" }] }));
    expect(await new OpenAiCompatibleClient(fetchFn).listModels(settings)).toEqual(["alpha", "zeta"]);
  });

  it("parseJsonObject відхиляє не-JSON і пошкоджений JSON", () => {
    expect(() => parseJsonObject("просто текст")).toThrow(DomainError);
    expect(() => parseJsonObject("{oops}")).toThrow(/пошкоджений/);
  });
});
