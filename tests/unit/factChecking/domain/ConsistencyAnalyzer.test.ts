import { ConsistencyAnalyzer } from "@/factChecking/domain/services/ConsistencyAnalyzer";

describe("ConsistencyAnalyzer (доменний сервіс)", () => {
  const analyzer = new ConsistencyAnalyzer();

  it("однакові відповіді (з різною пунктуацією й регістром) — повна згода", () => {
    expect(analyzer.agreement(["Канберра", "канберра.", "КАНБЕРРА!"])).toBe(1);
  });

  it("коротка відповідь усередині довшої вважається збігом", () => {
    expect(analyzer.similarity("1898", "у 1898 році")).toBe(1);
  });

  it("різні відповіді — модель вгадує", () => {
    expect(analyzer.agreement(["Франко", "Шевченко", "Українка"])).toBeCloseTo(1 / 3);
  });

  it("«не знаю» не збігається ні з чим", () => {
    expect(analyzer.agreement(["не знаю", "не знаю", "не знаю"])).toBe(0);
    expect(analyzer.agreement(["1898", "не знаю", "1898"])).toBeCloseTo(2 / 3);
  });

  it("порожній список — нуль згоди", () => {
    expect(analyzer.agreement([])).toBe(0);
  });

  it("дрібна описка не ламає збіг (Левенштейн)", () => {
    expect(analyzer.similarity("Коцюбинський", "Коцюбинскій")).toBeGreaterThan(0.75);
  });
});
