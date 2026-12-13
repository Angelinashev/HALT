import { Claim, ClaimId } from "@/factChecking/domain/Claim";
import { Evidence } from "@/factChecking/domain/Evidence";
import { Verdict } from "@/factChecking/domain/Verdict";
import { DomainError } from "@/shared/domain/DomainError";

describe("Claim (Entity)", () => {
  it("порожнє твердження заборонене", () => {
    expect(() => Claim.create(1, { statement: "   " })).toThrow(DomainError);
  });

  it("питання й пошуковий запит за замовчуванням дорівнюють твердженню", () => {
    const c = Claim.create(1, { statement: "КПІ засновано у 1898 році." });
    expect(c.question).toBe("КПІ засновано у 1898 році.");
    expect(c.searchQuery).toBe("КПІ засновано у 1898 році.");
  });

  it("ідентифікатор має бути додатним цілим", () => {
    expect(() => new ClaimId(0)).toThrow(DomainError);
    expect(() => new ClaimId(1.5)).toThrow(DomainError);
    expect(new ClaimId(2).equals(new ClaimId(2))).toBe(true);
  });

  it("вердикт без доказів заборонений", () => {
    const c = Claim.create(1, { statement: "Факт" });
    expect(() => c.assignVerdict(Verdict.of("supported"))).toThrow(DomainError);
    c.attachEvidence(Evidence.of(["так"]));
    c.assignVerdict(Verdict.of("supported"));
    expect(c.verdict?.kind).toBe("supported");
  });
});
