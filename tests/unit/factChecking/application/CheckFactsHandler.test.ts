import { CheckFactsHandler } from "@/factChecking/application/commands/CheckFactsHandler";
import { narrate } from "@/factChecking/application/ProgressNarrator";
import {
  GetFactCheckReportHandler,
  ListRecentChecksHandler,
} from "@/factChecking/application/queries/FactCheckQueries";
import { FactCheckId } from "@/factChecking/domain/FactCheck";
import { InMemoryFactCheckRepository } from "@/factChecking/infrastructure/persistence/FactCheckRepositories";
import { EventBus } from "@/shared/application/EventBus";
import { DomainError } from "@/shared/domain/DomainError";
import type { DomainEvent } from "@/shared/domain/DomainEvent";
import { FakeAnswerer, FakeExtractor, FakeJudge, FakeKnowledge } from "../../fakes";

const ANSWER = "КПІ засновано у 1898 році. У 1961 році тут навчався Юрій Гагарін.";
const CLAIMS = {
  language: "uk",
  claims: [
    {
      statement: "КПІ засновано у 1898 році.",
      quote: "КПІ засновано у 1898 році",
      question: "Коли засновано КПІ?",
      searchQuery: "КПІ",
    },
    {
      statement: "Гагарін навчався в КПІ.",
      quote: "тут навчався Юрій Гагарін",
      question: "Де навчався Гагарін?",
      searchQuery: "Гагарін",
    },
  ],
};

function setup(over: Partial<ConstructorParameters<typeof CheckFactsHandler>[0]> = {}) {
  const repository = new InMemoryFactCheckRepository();
  const events = new EventBus();
  const seen: DomainEvent[] = [];
  events.subscribe((e) => seen.push(e));
  const deps = {
    extractor: new FakeExtractor(CLAIMS),
    answerer: new FakeAnswerer([{ 1: "1898", 2: "Саратов" }]),
    knowledge: new FakeKnowledge({ КПІ: "КПІ засновано 1898 року." }),
    judge: new FakeJudge({
      1: ["supported", "так", "wikipedia"],
      2: ["contradicted", "навчався в Саратові", "consistency"],
    }),
    repository,
    events,
    options: async () => ({ sampleCount: 3, useKnowledgeBase: true }),
    ...over,
  };
  return { handler: new CheckFactsHandler(deps), deps, repository, seen };
}

describe("CheckFactsHandler (команда CQRS)", () => {
  it("повний сценарій: факти → докази → вердикт, з подіями та збереженням", async () => {
    // Arrange
    const { handler, repository, seen, deps } = setup();
    // Act
    const id = await handler.execute({ factCheckId: "fixed-id", question: "Про КПІ", answer: ANSWER });
    // Assert
    expect(id.value).toBe("fixed-id");
    const report = await new GetFactCheckReportHandler(repository).execute({ factCheckId: "fixed-id" });
    expect(report.status).toBe("completed");
    expect(report.summary).toEqual({ supported: 1, contradicted: 1, uncertain: 0 });
    expect(report.claims[0]!.knowledge?.title).toBe("КПІ");
    expect(report.claims[1]!.independentAnswers).toEqual(["Саратов", "Саратов", "Саратов"]);
    expect(seen.map((e) => e.type)).toEqual([
      "FactCheckStarted",
      "ClaimsExtracted",
      "EvidenceCollected",
      "FactCheckCompleted",
    ]);
    // перевіряльник отримав питання без відповіді AI
    expect((deps.answerer as FakeAnswerer).received[0]).toEqual([
      { id: 1, text: "Коли засновано КПІ?" },
      { id: 2, text: "Де навчався Гагарін?" },
    ]);
  });

  it("доменна політика знижує впевненість, якщо відповіді розходяться", async () => {
    const { handler, repository } = setup({
      answerer: new FakeAnswerer([
        { 1: "1898", 2: "Саратов" },
        { 1: "1898", 2: "Оренбург" },
        { 1: "1898", 2: "не знаю" },
      ]),
    });
    const id = await handler.execute({ question: "", answer: ANSWER });
    const report = await new GetFactCheckReportHandler(repository).execute({ factCheckId: id.value });
    expect(report.claims[1]!.verdict).toBe("uncertain");
  });

  it("відповідь без фактів завершується без зайвих запитів", async () => {
    const answerer = new FakeAnswerer([{}]);
    const { handler, repository } = setup({
      extractor: new FakeExtractor({ language: "uk", claims: [] }),
      answerer,
    });
    const id = await handler.execute({
      question: "",
      answer: "Дякую за питання, радий допомогти вам сьогодні!",
    });
    expect((await repository.findById(id))!.status).toBe("completed");
    expect(answerer.received).toHaveLength(0);
  });

  it("частина повторних запитів впала — перевірка продовжується", async () => {
    const { handler, repository } = setup({
      answerer: new FakeAnswerer([{ 1: "1898", 2: "Саратов" }, new Error("429")]),
    });
    const id = await handler.execute({ question: "", answer: ANSWER });
    const check = (await repository.findById(id))!;
    expect(check.status).toBe("completed");
    expect(check.claims[0]!.evidence!.independentAnswers).toEqual(["1898", "1898"]);
  });

  it("Вікіпедію можна вимкнути; збій джерела знань не ламає перевірку", async () => {
    const knowledge = new FakeKnowledge();
    const off = setup({ knowledge, options: async () => ({ sampleCount: 1, useKnowledgeBase: false }) });
    await off.handler.execute({ question: "", answer: ANSWER });
    expect(knowledge.queries).toEqual([]);

    const broken = setup({ knowledge: { lookup: () => Promise.reject(new Error("offline")) } });
    const id = await broken.handler.execute({ question: "", answer: ANSWER });
    expect((await broken.repository.findById(id))!.status).toBe("completed");
  });

  it("помилка (наприклад, немає ключа) → перевірка failed, помилка передається далі", async () => {
    const { handler, repository, seen } = setup({
      options: async () => {
        throw new DomainError("Для Groq потрібен ключ API");
      },
    });
    await expect(handler.execute({ factCheckId: "f1", question: "", answer: ANSWER })).rejects.toThrow(
      /ключ/,
    );
    const check = (await repository.findById(new FactCheckId("f1")))!;
    expect(check.status).toBe("failed");
    expect(seen.at(-1)!.type).toBe("FactCheckFailed");
  });

  it("закороткий текст відхиляється доменом ще до звернення до моделі", async () => {
    const extractor = new FakeExtractor(CLAIMS);
    const { handler } = setup({ extractor });
    await expect(handler.execute({ question: "", answer: "ок" })).rejects.toThrow(DomainError);
    expect(extractor.calls).toBe(0);
  });
});

describe("Запити (read side)", () => {
  it("історія повертає найновіші перевірки першими", async () => {
    const { handler, repository } = setup();
    await handler.execute({ factCheckId: "a", question: "", answer: ANSWER });
    await handler.execute({ factCheckId: "b", question: "", answer: ANSWER });
    const list = await new ListRecentChecksHandler(repository).execute({ limit: 5 });
    expect(list.map((r) => r.id)).toEqual(["b", "a"]);
  });

  it("неіснуюча перевірка — помилка", async () => {
    await expect(
      new GetFactCheckReportHandler(new InMemoryFactCheckRepository()).execute({ factCheckId: "nope" }),
    ).rejects.toThrow(DomainError);
  });

  it("ProgressNarrator перекладає події на текст для людини", () => {
    const base = { aggregateId: "x", occurredAt: new Date() };
    expect(narrate({ ...base, type: "ClaimsExtracted", claimCount: 3 } as never)).toMatch(/3/);
    expect(narrate({ ...base, type: "FactCheckCompleted" })).toBeNull();
  });
});
