import { Verdict } from "@/factChecking/domain/Verdict";

describe("Verdict (Value Object)", () => {
  it("невідомий вердикт перетворюється на uncertain", () => {
    // Arrange & Act
    const v = Verdict.of("maybe", " причина ", "none");
    // Assert
    expect(v.kind).toBe("uncertain");
    expect(v.reason).toBe("причина");
  });

  it('джерело "wikipedia" нормалізується до knowledge', () => {
    expect(Verdict.of("supported", "", "wikipedia").source).toBe("knowledge");
  });

  it("порівнюється за значенням і незмінний", () => {
    const a = Verdict.of("supported", "x", "consistency");
    const b = Verdict.of("supported", "x", "consistency");
    expect(a.equals(b)).toBe(true);
    expect(Object.isFrozen(a)).toBe(true);
  });

  it("withSource створює новий об'єкт, не змінюючи старий", () => {
    const a = Verdict.of("supported", "x", "none");
    const b = a.withSource("consistency");
    expect(a.source).toBe("none");
    expect(b.source).toBe("consistency");
  });
});
