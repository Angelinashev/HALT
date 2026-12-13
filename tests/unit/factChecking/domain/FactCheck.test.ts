import { Evidence, KnowledgeExcerpt } from "@/factChecking/domain/Evidence";
import { FactCheck, FactCheckId, MAX_ANSWER_CHARS, MAX_CLAIMS } from "@/factChecking/domain/FactCheck";
import { VerdictPolicy } from "@/factChecking/domain/services/VerdictPolicy";
import { Verdict } from "@/factChecking/domain/Verdict";
import { DomainError } from "@/shared/domain/DomainError";

const ANSWER = "Київський політехнічний інститут засновано у 1898 році. Першим ректором був Віктор Кирпичов.";
const start = () => FactCheck.start({ question: "Розкажи про КПІ", answer: ANSWER });
const drafts = [
  { statement: "КПІ засновано у 1898 році.", quote: "засновано у 1898 році" },
  { statement: "Першим ректором КПІ був Віктор Кирпичов.", quote: "Першим ректором був Віктор Кирпичов" },
];
const evidenceFor = (check: FactCheck, answers = ["так", "так", "так"]) =>
  new Map(check.claims.map((c) => [c.id.value, Evidence.of(answers)]));

describe("FactCheck (агрегат)", () => {
  describe("створення", () => {
    it("закороткий текст відхиляється", () => {
      expect(() => FactCheck.start({ question: "", answer: "короткий" })).toThrow(DomainError);
    });

    it("довгий текст обрізається до ліміту", () => {
      const check = FactCheck.start({ question: "", answer: "а".repeat(MAX_ANSWER_CHARS + 500) });
      expect(check.answer).toHaveLength(MAX_ANSWER_CHARS);
    });

    it("публікує подію FactCheckStarted з власним id", () => {
      const id = new FactCheckId("abc");
      const check = FactCheck.start({ id, question: "", answer: ANSWER });
      const events = check.pullEvents();
      expect(events.map((e) => e.type)).toEqual(["FactCheckStarted"]);
      expect(events[0]!.aggregateId).toBe("abc");
      expect(check.pullEvents()).toEqual([]);
    });
  });

  describe("виділення тверджень", () => {
    it(`бере не більше ${MAX_CLAIMS} тверджень і нумерує їх з 1`, () => {
      const check = start();
      check.recordClaims(
        Array.from({ length: 12 }, (_, i) => ({ statement: `Факт ${i}` })),
        "uk",
      );
      expect(check.claims).toHaveLength(MAX_CLAIMS);
      expect(check.claims.map((c) => c.id.value)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
      expect(check.status).toBe("claimsExtracted");
    });

    it("порожні твердження відкидаються; без фактів перевірка одразу завершена", () => {
      const check = start();
      check.recordClaims([{ statement: "  " }], "uk");
      expect(check.status).toBe("completed");
      expect(check.pullEvents().map((e) => e.type)).toContain("FactCheckCompleted");
    });

    it("некоректний код мови замінюється на uk", () => {
      const check = start();
      check.recordClaims(drafts, "Ukrainian");
      expect(check.language).toBe("uk");
    });

    it("повторне виділення заборонене", () => {
      const check = start();
      check.recordClaims(drafts, "uk");
      expect(() => check.recordClaims(drafts, "uk")).toThrow(DomainError);
    });
  });

  describe("докази та вердикт", () => {
    it("докази до виділення тверджень заборонені", () => {
      expect(() => start().attachEvidence(new Map())).toThrow(DomainError);
    });

    it("докази мають бути для КОЖНОГО твердження", () => {
      const check = start();
      check.recordClaims(drafts, "uk");
      expect(() => check.attachEvidence(new Map([[1, Evidence.of(["так"])]]))).toThrow(/2/);
    });

    it("вердикт до збору доказів заборонений", () => {
      const check = start();
      check.recordClaims(drafts, "uk");
      expect(() => check.judge(new Map(), new VerdictPolicy())).toThrow(DomainError);
    });

    it("повний сценарій: вердикти проходять через політику, підсумок рахується", () => {
      // Arrange
      const check = start();
      check.recordClaims(drafts, "uk");
      const wiki = new KnowledgeExcerpt("КПІ", "https://uk.wikipedia.org/wiki/КПІ", "Засновано 1898.");
      check.attachEvidence(
        new Map([
          [1, Evidence.of(["1898", "1898", "1898"], wiki)],
          [2, Evidence.of(["Кирпичов", "Шиллер", "не знаю"])],
        ]),
      );
      // Act
      check.judge(
        new Map([
          [1, Verdict.of("supported", "Вікіпедія підтверджує", "wikipedia")],
          [2, Verdict.of("supported", "впевнений", "consistency")],
        ]),
        new VerdictPolicy(),
      );
      // Assert
      expect(check.status).toBe("completed");
      expect(check.claims[0]!.verdict!.kind).toBe("supported");
      expect(check.claims[1]!.verdict!.kind).toBe("uncertain"); // відповіді розходяться
      expect(check.summary()).toEqual({ supported: 1, contradicted: 0, uncertain: 1 });
      expect(check.pullEvents().map((e) => e.type)).toEqual([
        "FactCheckStarted",
        "ClaimsExtracted",
        "EvidenceCollected",
        "FactCheckCompleted",
      ]);
    });

    it("твердження без вердикту від перевіряльника стає uncertain", () => {
      const check = start();
      check.recordClaims(drafts, "uk");
      check.attachEvidence(evidenceFor(check));
      check.judge(new Map(), new VerdictPolicy());
      expect(check.claims.every((c) => c.verdict!.kind === "uncertain")).toBe(true);
    });
  });

  describe("збій", () => {
    it("незавершену перевірку можна провалити", () => {
      const check = start();
      check.fail("мережа");
      expect(check.status).toBe("failed");
      expect(check.failureReason).toBe("мережа");
    });

    it("завершену перевірку провалити не можна", () => {
      const check = start();
      check.recordClaims([], "uk");
      expect(() => check.fail("x")).toThrow(DomainError);
    });
  });

  it("знімок і відновлення зберігають стан повністю", () => {
    const check = start();
    check.recordClaims(drafts, "en");
    check.attachEvidence(evidenceFor(check, ["a", "a", "a"]));
    check.judge(new Map([[1, Verdict.of("contradicted", "ні", "consistency")]]), new VerdictPolicy());

    const restored = FactCheck.restore(JSON.parse(JSON.stringify(check.toSnapshot())));

    expect(restored.toSnapshot()).toEqual(check.toSnapshot());
    expect(restored.id.equals(check.id)).toBe(true);
    expect(restored.pullEvents()).toEqual([]);
  });

  it("FactCheckId не може бути порожнім", () => {
    expect(() => new FactCheckId("")).toThrow(DomainError);
    expect(FactCheckId.generate().toString()).toMatch(/[0-9a-f-]{36}/);
  });
});
