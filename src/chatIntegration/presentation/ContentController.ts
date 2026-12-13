import { ChatTurn } from "../domain/ChatTurn";
import type { ChatSiteAdapter } from "../infrastructure/ChatSiteAdapters";
import { requestCheck } from "./CheckClient";
import { Highlighter } from "./Highlighter";
import { createShadowHost, esc, ReportView } from "./ReportView";

const MIN_SELECTION = 40;

/** Вбудовує інтерфейс у сторінку: кнопки під відповідями чату та перевірку виділеного тексту. */
export class ContentController {
  private fab: HTMLElement | null = null;
  private panel: HTMLElement | null = null;
  private scanTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly doc: Document,
    private readonly site: ChatSiteAdapter,
  ) {}

  start(): void {
    if (this.site.isKnownSite || this.site.findAnswerElements(this.doc).length) {
      new MutationObserver(() => this.scheduleScan()).observe(this.doc.body, {
        childList: true,
        subtree: true,
      });
      this.scan();
    }
    this.doc.addEventListener("mouseup", (e) => this.onMouseUp(e));
  }

  // ───────── кнопки під відповідями ─────────
  private scheduleScan(): void {
    clearTimeout(this.scanTimer);
    this.scanTimer = setTimeout(() => this.scan(), 700);
  }

  scan(): void {
    for (const answer of this.site.findAnswerElements(this.doc)) {
      if (answer.nextElementSibling?.classList.contains("aid-host")) continue;
      const { host, root } = createShadowHost(this.doc);
      root.innerHTML += `<button class="btn">🔍 Перевірити на галюцинації</button><div class="out"></div>`;
      const button = root.querySelector<HTMLButtonElement>(".btn")!;
      const view = new ReportView(root.querySelector<HTMLElement>(".out")!, new Highlighter(answer));
      button.onclick = () => {
        let turn: ChatTurn;
        try {
          turn = this.site.toTurn(answer);
        } catch (e) {
          return view.showError((e as Error).message);
        }
        button.disabled = true;
        requestCheck(turn, view, () => {
          button.disabled = false;
          button.textContent = "🔁 Перевірити ще раз";
        });
      };
      answer.insertAdjacentElement("afterend", host);
    }
  }

  // ───────── перевірка виділеного тексту ─────────
  private onMouseUp(event: MouseEvent): void {
    if (event.composedPath().some((n) => (n as Element).classList?.contains("aid-host"))) return;
    setTimeout(() => this.showSelectionButton(), 10);
  }

  private showSelectionButton(): void {
    this.fab?.remove();
    this.fab = null;
    const selection = this.doc.getSelection();
    const text = selection?.toString().trim() ?? "";
    if (!selection || text.length < MIN_SELECTION || !selection.rangeCount) return;

    const range = selection.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    const container = range.commonAncestorContainer;
    const scope =
      container.nodeType === Node.ELEMENT_NODE ? (container as HTMLElement) : container.parentElement;
    const win = this.doc.defaultView!;

    const { host, root } = createShadowHost(this.doc);
    host.style.cssText = `position:absolute;z-index:2147483647;top:${rect.bottom + win.scrollY + 6}px;left:${Math.max(8, rect.left + win.scrollX)}px;`;
    root.innerHTML += `<button class="btn" style="box-shadow:0 2px 8px rgba(0,0,0,.15)">🔍 Перевірити факти</button>`;
    const button = root.querySelector<HTMLButtonElement>(".btn")!;
    button.addEventListener("mousedown", (e) => e.preventDefault()); // не скидати виділення
    button.onclick = () => {
      this.fab?.remove();
      this.fab = null;
      this.openPanel(text, scope);
    };
    this.doc.body.appendChild(host);
    this.fab = host;
  }

  private openPanel(text: string, scope: HTMLElement | null): void {
    this.panel?.remove();
    const { host, root } = createShadowHost(this.doc);
    host.style.cssText =
      "position:fixed;z-index:2147483647;right:16px;bottom:16px;width:min(420px,calc(100vw - 32px));max-height:70vh;overflow:auto;";
    root.innerHTML += `<div class="card panel" style="margin:0"><div class="head">🕵️ ${esc("AI Детектив")} <button class="x" title="Закрити">×</button></div><div class="out"></div></div>`;
    root.querySelector<HTMLButtonElement>(".x")!.onclick = () => {
      host.remove();
      this.panel = null;
    };
    this.doc.body.appendChild(host);
    this.panel = host;

    const view = new ReportView(
      root.querySelector<HTMLElement>(".out")!,
      scope ? new Highlighter(scope) : null,
    );
    try {
      requestCheck(new ChatTurn("", text), view);
    } catch (e) {
      view.showError((e as Error).message);
    }
  }
}
