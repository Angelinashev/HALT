import { WikipediaKnowledgeSource } from "@/factChecking/infrastructure/knowledge/WikipediaKnowledgeSource";
import {
  LlmClaimExtractor,
  LlmIndependentAnswerer,
  LlmJudge,
} from "@/factChecking/infrastructure/llm/LlmAdapters";
import { ChromeSessionFactCheckRepository } from "@/factChecking/infrastructure/persistence/FactCheckRepositories";
import { FactCheck } from "@/factChecking/domain/FactCheck";
import { ProviderSettings } from "@/settings/domain/ProviderSettings";
import type { OpenAiCompatibleClient } from "@/shared/infrastructure/OpenAiCompatibleClient";

const settings = async () => ProviderSettings.defaults();
const clientReturning = (value: unknown) =>
  ({ chatJson: vi.fn().mockResolvedValue(value) }) as unknown as OpenAiCompatibleClient;

describe("LLM-адаптери: переклад відповіді моделі на доменні об'єкти", () => {
  it("екстрактор перейменовує поля моделі на поля домену", async () => {
    const client = clientReturning({
      lang: "en",
      claims: [{ claim: "A", quote: "q", question: "?", search: "s" }],
    });
    const r = await new LlmClaimExtractor(client, settings).extract("", "answer");
    expect(r).toEqual({
      language: "en",
      claims: [{ statement: "A", quote: "q", question: "?", searchQuery: "s" }],
    });
  });

  it("незалежні відповіді: id з відповіді, інакше за порядком; значення стають рядками", async () => {
    const client = clientReturning({ answers: [{ id: 1, answer: "Канберра" }, { answer: 1898 }] });
    const r = await new LlmIndependentAnswerer(client, settings).answer([
      { id: 1, text: "?" },
      { id: 2, text: "?" },
    ]);
    expect([...r.entries()]).toEqual([
      [1, "Канберра"],
      [2, "1898"],
    ]);
  });

  it("суддя: вердикти без id ігноруються, джерело wikipedia → knowledge", async () => {
    const client = clientReturning({
      results: [{ id: 1, verdict: "supported", reason: "r", source: "wikipedia" }, { verdict: "x" }],
    });
    const r = await new LlmJudge(client, settings).judge([
      { id: 1, statement: "s", independentAnswers: [], knowledgeText: null },
    ]);
    expect(r.size).toBe(1);
    expect(r.get(1)!.source).toBe("knowledge");
  });
});

describe("WikipediaKnowledgeSource", () => {
  it("збирає уривки пошуку та вступи статей у KnowledgeExcerpt", async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            query: { search: [{ title: "КПІ", snippet: 'засновано <span class="m">1898</span>' }] },
          }),
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ query: { pages: { "1": { title: "КПІ", extract: "Університет у Києві." } } } }),
        ),
      );
    const r = await new WikipediaKnowledgeSource(fetchFn).lookup("КПІ", "uk");
    expect(r!.title).toBe("КПІ");
    expect(r!.url).toBe("https://uk.wikipedia.org/wiki/%D0%9A%D0%9F%D0%86");
    expect(r!.text).toContain("засновано 1898");
    expect(r!.text).toContain("Університет у Києві.");
  });

  it("нічого не знайдено → null; некоректна мова → uk", async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response(JSON.stringify({ query: { search: [] } })));
    expect(await new WikipediaKnowledgeSource(fetchFn).lookup("щось", "Ukrainian")).toBeNull();
    expect(fetchFn.mock.calls[0]![0]).toMatch(/^https:\/\/uk\.wikipedia\.org/);
  });
});

describe("ChromeSessionFactCheckRepository", () => {
  const fakeArea = () => {
    let data: Record<string, unknown> = {};
    return {
      get: async (key: string) => ({ [key]: data[key] }),
      set: async (items: Record<string, unknown>) => {
        data = { ...data, ...items };
      },
    } as unknown as chrome.storage.StorageArea;
  };
  const make = (i: number) => FactCheck.start({ question: "", answer: `Достатньо довгий текст номер ${i}.` });

  it("зберігає, оновлює без дублікатів і тримає обмежену кількість", async () => {
    const repo = new ChromeSessionFactCheckRepository(fakeArea(), 2);
    const [a, b, c] = [make(1), make(2), make(3)];
    await repo.save(a);
    await repo.save(b);
    await repo.save(a); // оновлення переносить у кінець
    await repo.save(c);
    expect((await repo.findRecent(10)).map((x) => x.id.value)).toEqual([c.id.value, a.id.value]);
    expect(await repo.findById(b.id)).toBeNull();
  });
});
