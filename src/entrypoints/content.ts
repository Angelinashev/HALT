import { resolveChatSite } from "../chatIntegration/infrastructure/ChatSiteAdapters";
import { ContentController } from "../chatIntegration/presentation/ContentController";

declare global {
  interface Window {
    __halt?: boolean;
  }
}

if (!window.__halt) {
  window.__halt = true;
  new ContentController(document, resolveChatSite(location.hostname)).start();
}
