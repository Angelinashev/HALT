import type { VerdictKind } from "../../factChecking/domain/Verdict";

export const VERDICT_COLOR: Record<VerdictKind, string> = {
  supported: "#bbf7d0",
  contradicted: "#fecaca",
  uncertain: "#fde68a",
};

const MARK_CLASS = "halt-mark";
const UI_HOST_CLASS = "halt-host";

/** Підсвічує цитати тверджень прямо в тексті відповіді. */
export class Highlighter {
  constructor(private readonly scope: HTMLElement) {}

  clear(): void {
    this.scope.querySelectorAll(`mark.${MARK_CLASS}`).forEach((m) => m.replaceWith(...m.childNodes));
    this.scope.normalize();
  }

  /**
   * Шукає цитату в тексті. Якщо точного збігу немає (цитата перетинає жирний шрифт чи посилання),
   * пробує найдовший суцільний шматок цитати, але не коротший за 3 слова.
   */
  highlight(quote: string, verdict: VerdictKind, tooltip: string): HTMLElement | null {
    const words = quote.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return null;
    const whole = this.markFirst(words.join(" "), verdict, tooltip);
    if (whole) return whole;
    for (let size = words.length - 1; size >= 3; size--) {
      for (let start = 0; start + size <= words.length; start++) {
        const mark = this.markFirst(words.slice(start, start + size).join(" "), verdict, tooltip);
        if (mark) return mark;
      }
    }
    return null;
  }

  private markFirst(needle: string, verdict: VerdictKind, tooltip: string): HTMLElement | null {
    const doc = this.scope.ownerDocument;
    const walker = doc.createTreeWalker(this.scope, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) =>
        n.parentElement?.closest(`.${UI_HOST_CLASS}, mark.${MARK_CLASS}`)
          ? NodeFilter.FILTER_REJECT
          : NodeFilter.FILTER_ACCEPT,
    });
    for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
      const index = node.data.indexOf(needle);
      if (index < 0) continue;
      const range = doc.createRange();
      range.setStart(node, index);
      range.setEnd(node, index + needle.length);
      const mark = doc.createElement("mark");
      mark.className = MARK_CLASS;
      mark.title = tooltip;
      mark.style.cssText = `background:${VERDICT_COLOR[verdict]};color:inherit;border-radius:3px;padding:0 1px;`;
      range.surroundContents(mark);
      return mark;
    }
    return null;
  }
}
