import { resolveChatSite } from "../chatIntegration/infrastructure/ChatSiteAdapters";
import { ContentController } from "../chatIntegration/presentation/ContentController";

declare global {
  interface Window {
    __aiDetective?: boolean;
  }
}

if (!window.__aiDetective) {
  window.__aiDetective = true;
  new ContentController(document, resolveChatSite(location.hostname)).start();
}
