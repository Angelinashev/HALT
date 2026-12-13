import { CHECK_PORT, type CheckPortMessage, type CheckRequestMessage } from "../../shared/messaging/contract";
import type { ChatTurn } from "../domain/ChatTurn";
import type { ReportView } from "./ReportView";

/** Надсилає ChatTurn фоновому сервісу й передає відповіді у ReportView. */
export function requestCheck(turn: ChatTurn, view: ReportView, onDone?: () => void): void {
  view.showProgress("Починаю…");
  let port: chrome.runtime.Port;
  try {
    port = chrome.runtime.connect({ name: CHECK_PORT });
  } catch {
    view.showError("Розширення оновилось — перезавантажте сторінку.");
    onDone?.();
    return;
  }
  port.onMessage.addListener((msg: CheckPortMessage) => {
    if (msg.type === "progress") return view.showProgress(msg.text);
    if (msg.type === "error") view.showError(msg.message);
    if (msg.type === "result") view.showReport(msg.report);
    onDone?.();
    port.disconnect();
  });
  const request: CheckRequestMessage = { question: turn.question, answer: turn.answer };
  port.postMessage(request);
}
