import type { FactCheckReport } from "../../factChecking/application/queries/FactCheckReport";
import type { VerdictKind } from "../../factChecking/domain/Verdict";
import { Highlighter, VERDICT_COLOR } from "./Highlighter";

export const ICON: Record<VerdictKind, string> = { supported: "🟢", contradicted: "🔴", uncertain: "🟡" };
export const LABEL: Record<VerdictKind, string> = {
  supported: "підтверджено",
  contradicted: "схоже на помилку",
  uncertain: "модель вгадує / не підтверджено",
};

export const CSS = `
  :host { all: initial; }
  * { box-sizing: border-box; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; }
  .btn { font-size: 13px; padding: 6px 12px; margin: 6px 0; border-radius: 8px; border: 1px solid #d4d4d8;
         background: #fff; color: #18181b; cursor: pointer; }
  .btn:hover { background: #f4f4f5; } .btn:disabled { opacity: .6; cursor: wait; }
  .card { background: #fff; color: #18181b; border: 1px solid #e4e4e7; border-radius: 12px; padding: 12px 14px;
          margin: 4px 0 12px; font-size: 14px; line-height: 1.45; box-shadow: 0 1px 3px rgba(0,0,0,.06); }
  .muted { color: #52525b; font-size: 13px; padding: 4px 0; }
  .err { color: #b91c1c; font-size: 13px; padding: 4px 0; }
  .sum { font-weight: 600; margin-bottom: 8px; }
  .item { padding: 8px 0; border-top: 1px solid #f4f4f5; cursor: pointer; }
  .item:first-of-type { border-top: 0; }
  .claim { font-weight: 500; } .tag { font-size: 12px; padding: 1px 6px; border-radius: 6px; margin-left: 4px; }
  .reason { color: #3f3f46; font-size: 13px; margin-top: 2px; }
  details { font-size: 12px; color: #52525b; margin-top: 4px; } summary { cursor: pointer; }
  a { color: #2563eb; }
  .head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; font-weight: 600; }
  .x { border: 0; background: none; font-size: 18px; cursor: pointer; color: #52525b; }
  .foot { font-size: 11px; color: #71717a; margin-top: 8px; }
  .panel { box-shadow: 0 8px 30px rgba(0,0,0,.18); }
  .panel .card { border: 0; box-shadow: none; padding: 0; margin: 0; }
`;

export const esc = (s: unknown): string =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );

/** Створює ізольований (Shadow DOM) контейнер, щоб стилі сайту й розширення не змішувались. */
export function createShadowHost(doc: Document): { host: HTMLElement; root: ShadowRoot } {
  const host = doc.createElement("div");
  host.className = "halt-host";
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `<style>${CSS}</style>`;
  return { host, root };
}

/** Відображає хід і результат перевірки в контейнері. */
export class ReportView {
  constructor(
    private readonly out: HTMLElement,
    private readonly highlighter: Highlighter | null,
  ) {}

  showProgress(text: string): void {
    this.out.innerHTML = `<div class="card"><div class="muted">⏳ ${esc(text)}</div></div>`;
  }

  showError(message: string): void {
    this.out.innerHTML = `<div class="card"><div class="err">⚠️ ${esc(message)}</div></div>`;
  }

  showReport(report: FactCheckReport): void {
    this.highlighter?.clear();
    if (report.claims.length === 0) {
      this.out.innerHTML = `<div class="card"><div class="muted">У тексті немає конкретних фактів, які можна перевірити.</div></div>`;
      return;
    }
    const { supported, uncertain, contradicted } = report.summary;
    const items = report.claims
      .map(
        (c, i) => `
      <div class="item" data-i="${i}">
        <div><span class="claim">${ICON[c.verdict]} ${esc(c.statement)}</span>
             <span class="tag" style="background:${VERDICT_COLOR[c.verdict]}">${LABEL[c.verdict]}</span></div>
        ${c.reason ? `<div class="reason">${esc(c.reason)}</div>` : ""}
        <details><summary>Докази</summary>
          Незалежні відповіді моделі: ${c.independentAnswers.map((x) => `«${esc(x)}»`).join(", ") || "—"}<br>
          Вікіпедія: ${c.knowledge ? `<a href="${esc(c.knowledge.url)}" target="_blank" rel="noopener">${esc(c.knowledge.title)}</a>` : "не знайдено"}
        </details>
      </div>`,
      )
      .join("");
    this.out.innerHTML = `<div class="card">
        <div class="sum">${ICON.supported} ${supported} &nbsp; ${ICON.uncertain} ${uncertain} &nbsp; ${ICON.contradicted} ${contradicted}</div>
        ${items}
        <div class="foot">Автоматична перевірка теж може помилятись. Важливе перевіряйте за джерелом.</div>
      </div>`;

    const marks = report.claims.map(
      (c) => this.highlighter?.highlight(c.quote, c.verdict, `${LABEL[c.verdict]}: ${c.reason}`) ?? null,
    );
    this.out.querySelectorAll<HTMLElement>(".item").forEach((el) => {
      el.addEventListener("click", (e) => {
        if ((e.target as HTMLElement).closest("details, a")) return;
        const mark = marks[Number(el.dataset.i)];
        if (!mark) return;
        mark.scrollIntoView({ behavior: "smooth", block: "center" });
        mark.animate?.([{ outline: "2px solid #18181b" }, { outline: "none" }], 1200);
      });
    });
  }
}
