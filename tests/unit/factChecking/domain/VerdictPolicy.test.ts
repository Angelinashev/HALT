import { Evidence, KnowledgeExcerpt } from "@/factChecking/domain/Evidence";
import { VerdictPolicy } from "@/factChecking/domain/services/VerdictPolicy";
import { Verdict } from "@/factChecking/domain/Verdict";

const wiki = new KnowledgeExcerpt("КПІ", "https://uk.wikipedia.org/wiki/КПІ", "Засновано 1898 року.");

describe("VerdictPolicy: вердикт не може бути впевненішим за докази", () => {
  const policy = new VerdictPolicy();

  it("uncertain приймається як є", () => {
    const raw = Verdict.uncertain("мало даних");
    expect(policy.reconcile(raw, Evidence.of([]))).toBe(raw);
  });

  it("посилання на Вікіпедію приймається, якщо уривок справді є", () => {
    const raw = Verdict.of("contradicted", "інша дата", "wikipedia");
    expect(policy.reconcile(raw, Evidence.of(["1898", "1900", "1910"], wiki)).kind).toBe("contradicted");
  });

  it("посилання на Вікіпедію без уривка + розбіжні відповіді → uncertain", () => {
    // Arrange: перевіряльник «вигадав» джерело
    const raw = Verdict.of("supported", "так написано у Вікіпедії", "wikipedia");
    // Act
    const result = policy.reconcile(raw, Evidence.of(["1898", "1910", "не знаю"]));
    // Assert
    expect(result.kind).toBe("uncertain");
    expect(result.reason).toMatch(/вгадує/);
  });

  it("узгоджені відповіді (≥ 2/3) підтримують вердикт, джерело — consistency", () => {
    const result = policy.reconcile(
      Verdict.of("supported", "ok", "none"),
      Evidence.of(["1898", "1898", "у 1898 році"]),
    );
    expect(result.kind).toBe("supported");
    expect(result.source).toBe("consistency");
  });

  it("без доказів узагалі — uncertain", () => {
    expect(policy.reconcile(Verdict.of("contradicted", "", "none"), null).kind).toBe("uncertain");
  });
});
