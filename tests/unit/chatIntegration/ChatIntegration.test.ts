// @vitest-environment jsdom
import { ChatTurn } from "@/chatIntegration/domain/ChatTurn";
import { resolveChatSite } from "@/chatIntegration/infrastructure/ChatSiteAdapters";
import { Highlighter } from "@/chatIntegration/presentation/Highlighter";
import { ReportView } from "@/chatIntegration/presentation/ReportView";
import type { FactCheckReport } from "@/factChecking/application/queries/FactCheckReport";
import { DomainError } from "@/shared/domain/DomainError";

describe("ChatTurn (Value Object)", () => {
  it("порожня відповідь заборонена, пробіли обрізаються", () => {
    expect(() => new ChatTurn("q", "  ")).toThrow(DomainError);
    expect(new ChatTurn(" q ", " a ").question).toBe("q");
  });
});

describe("Адаптери сайтів чатів (ACL, Strategy)", () => {
  it("розпізнає сайти за адресою, на невідомих — запасний адаптер", () => {
    expect(resolveChatSite("chatgpt.com").name).toBe("ChatGPT");
    expect(resolveChatSite("claude.ai").name).toBe("Claude");
    expect(resolveChatSite("gemini.google.com").name).toBe("Gemini");
    expect(resolveChatSite("example.com").isKnownSite).toBe(false);
  });

  it("знаходить зовнішні відповіді й питання, що передує кожній", () => {
    // Arrange
    document.body.innerHTML = `
      <div data-message-author-role="user">Питання 1</div>
      <div data-message-author-role="assistant" id="a1">Відповідь 1 <div data-message-author-role="assistant">вкладене</div></div>
      <div data-message-author-role="user">Питання 2</div>
      <div data-message-author-role="assistant" id="a2">Відповідь 2</div>`;
    const site = resolveChatSite("chatgpt.com");
    // Act
    const answers = site.findAnswerElements(document);
    // Assert
    expect(answers.map((a) => a.id)).toEqual(["a1", "a2"]);
    expect(site.toTurn(answers[1]!).question).toBe("Питання 2");
    expect(site.toTurn(answers[0]!).question).toBe("Питання 1");
  });
});

describe("Highlighter", () => {
  it("підсвічує точну цитату", () => {
    document.body.innerHTML = `<p id="p">КПІ засновано у 1898 році в Києві.</p>`;
    const scope = document.getElementById("p")!;
    const mark = new Highlighter(scope).highlight("засновано у 1898 році", "supported", "ok");
    expect(mark?.textContent).toBe("засновано у 1898 році");
  });

  it("якщо цитата перетинає жирний шрифт — підсвічує шматок, а clear() усе прибирає", () => {
    document.body.innerHTML = `<p id="p">Першим ректором був <b>Віктор Кирпичов</b> з Петербурга.</p>`;
    const scope = document.getElementById("p")!;
    const h = new Highlighter(scope);
    expect(h.highlight("Першим ректором був Віктор Кирпичов", "contradicted", "x")?.textContent).toBe(
      "Першим ректором був",
    );
    h.clear();
    expect(scope.querySelectorAll("mark").length).toBe(0);
    expect(scope.textContent).toBe("Першим ректором був Віктор Кирпичов з Петербурга.");
  });

  it("неіснуюча цитата → null", () => {
    document.body.innerHTML = `<p id="p">Текст</p>`;
    expect(
      new Highlighter(document.getElementById("p")!).highlight("чогось тут немає", "uncertain", ""),
    ).toBeNull();
  });
});

describe("ReportView", () => {
  const report: FactCheckReport = {
    id: "1",
    status: "completed",
    startedAt: new Date().toISOString(),
    questionPreview: "",
    answerPreview: "",
    summary: { supported: 1, contradicted: 0, uncertain: 0 },
    failureReason: null,
    claims: [
      {
        id: 1,
        statement: "<script>x</script>",
        quote: "засновано",
        verdict: "supported",
        reason: "так",
        source: "knowledge",
        independentAnswers: ["1898"],
        knowledge: null,
      },
    ],
  };

  it("показує підсумок, екранує HTML і підсвічує цитати", () => {
    document.body.innerHTML = `<p id="p">КПІ засновано давно.</p><div id="out"></div>`;
    const out = document.getElementById("out")!;
    new ReportView(out, new Highlighter(document.getElementById("p")!)).showReport(report);
    expect(out.querySelector(".sum")!.textContent).toContain("1");
    expect(out.innerHTML).not.toContain("<script>");
    expect(document.querySelectorAll("mark.halt-mark")).toHaveLength(1);
  });

  it("порожній звіт і помилка мають зрозумілі повідомлення", () => {
    const out = document.createElement("div");
    const view = new ReportView(out, null);
    view.showReport({ ...report, claims: [] });
    expect(out.textContent).toMatch(/немає конкретних фактів/);
    view.showError("Ключ API не підходить");
    expect(out.textContent).toMatch(/Ключ API/);
  });
});
