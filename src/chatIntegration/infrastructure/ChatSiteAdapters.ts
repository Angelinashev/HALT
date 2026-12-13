import { ChatTurn } from "../domain/ChatTurn";

/**
 * Anti-Corruption Layer до розмітки сайтів чатів (патерн Strategy).
 * Кожен сайт має свою DOM-структуру, яка часто змінюється; вся ця нестабільність
 * ізольована тут і перекладається на доменний ChatTurn.
 */
export interface ChatSiteAdapter {
  readonly name: string;
  /** Чи адаптер знайдений за адресою сайту (а не запасний). */
  readonly isKnownSite: boolean;
  findAnswerElements(root: ParentNode): HTMLElement[];
  toTurn(answerElement: HTMLElement): ChatTurn;
}

export class SelectorChatSiteAdapter implements ChatSiteAdapter {
  constructor(
    readonly name: string,
    private readonly hostPattern: RegExp,
    private readonly assistantSelector: string,
    private readonly userSelector: string,
    readonly isKnownSite = true,
  ) {}

  matches(hostname: string): boolean {
    return this.hostPattern.test(hostname);
  }

  asFallback(): SelectorChatSiteAdapter {
    return new SelectorChatSiteAdapter(
      this.name,
      this.hostPattern,
      this.assistantSelector,
      this.userSelector,
      false,
    );
  }

  /** Лише зовнішні контейнери відповідей (без вкладених збігів). */
  findAnswerElements(root: ParentNode): HTMLElement[] {
    return [...root.querySelectorAll<HTMLElement>(this.assistantSelector)].filter(
      (el) => !el.parentElement?.closest(this.assistantSelector),
    );
  }

  /** Питання — останнє повідомлення користувача перед відповіддю. */
  toTurn(answerElement: HTMLElement): ChatTurn {
    let question: Element | null = null;
    for (const u of answerElement.ownerDocument.querySelectorAll(this.userSelector)) {
      if (u.compareDocumentPosition(answerElement) & Node.DOCUMENT_POSITION_FOLLOWING) question = u;
    }
    return new ChatTurn(textOf(question), textOf(answerElement));
  }
}

function textOf(el: Element | null): string {
  if (!el) return "";
  return (el as HTMLElement).innerText ?? el.textContent ?? "";
}

export const CHAT_SITES: readonly SelectorChatSiteAdapter[] = [
  new SelectorChatSiteAdapter(
    "ChatGPT",
    /(^|\.)(chatgpt\.com|chat\.openai\.com)$/,
    '[data-message-author-role="assistant"]',
    '[data-message-author-role="user"]',
  ),
  new SelectorChatSiteAdapter(
    "Claude",
    /(^|\.)claude\.ai$/,
    ".font-claude-response",
    '[data-testid="user-message"]',
  ),
  new SelectorChatSiteAdapter("Gemini", /(^|\.)gemini\.google\.com$/, "model-response", "user-query"),
];

/** Адаптер для сайту; на невідомих сайтах — запасний із розміткою ChatGPT (сумісні клони, тести). */
export function resolveChatSite(hostname: string): ChatSiteAdapter {
  return CHAT_SITES.find((s) => s.matches(hostname)) ?? CHAT_SITES[0]!.asFallback();
}
