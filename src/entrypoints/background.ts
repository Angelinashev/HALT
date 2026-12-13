/**
 * Composition Root фонового сервісу: тут і тільки тут конкретні адаптери з'єднуються з портами.
 */
import { EventBus } from "../shared/application/EventBus";
import { OpenAiCompatibleClient } from "../shared/infrastructure/OpenAiCompatibleClient";
import { CHECK_PORT, type CheckPortMessage, type CheckRequestMessage } from "../shared/messaging/contract";
import { CheckFactsHandler } from "../factChecking/application/commands/CheckFactsHandler";
import { narrate } from "../factChecking/application/ProgressNarrator";
import { GetFactCheckReportHandler } from "../factChecking/application/queries/FactCheckQueries";
import { FactCheckId } from "../factChecking/domain/FactCheck";
import { WikipediaKnowledgeSource } from "../factChecking/infrastructure/knowledge/WikipediaKnowledgeSource";
import {
  LlmClaimExtractor,
  LlmIndependentAnswerer,
  LlmJudge,
} from "../factChecking/infrastructure/llm/LlmAdapters";
import { ChromeSessionFactCheckRepository } from "../factChecking/infrastructure/persistence/FactCheckRepositories";
import { ChromeStorageSettingsRepository } from "../settings/infrastructure/SettingsInfrastructure";

const settingsRepo = new ChromeStorageSettingsRepository();
const loadSettings = () => settingsRepo.load();
const client = new OpenAiCompatibleClient();
const factChecks = new ChromeSessionFactCheckRepository();
const events = new EventBus();

const checkFacts = new CheckFactsHandler({
  extractor: new LlmClaimExtractor(client, loadSettings),
  answerer: new LlmIndependentAnswerer(client, loadSettings),
  judge: new LlmJudge(client, loadSettings),
  knowledge: new WikipediaKnowledgeSource(),
  repository: factChecks,
  events,
  options: async () => {
    const s = await loadSettings();
    s.assertReady();
    return { sampleCount: s.sampleCount.value, useKnowledgeBase: s.useKnowledgeBase };
  },
});
const getReport = new GetFactCheckReportHandler(factChecks);

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== CHECK_PORT) return;
  port.onMessage.addListener(async (req: CheckRequestMessage) => {
    const send = (m: CheckPortMessage) => {
      try {
        port.postMessage(m);
      } catch {
        /* вкладку закрили */
      }
    };
    const id = FactCheckId.generate();
    const unsubscribe = events.subscribe((e) => {
      if (e.aggregateId !== id.value) return;
      const text = narrate(e);
      if (text) send({ type: "progress", text });
    });
    try {
      await checkFacts.execute({ factCheckId: id.value, question: req.question, answer: req.answer });
      send({ type: "result", report: await getReport.execute({ factCheckId: id.value }) });
    } catch (error) {
      send({ type: "error", message: error instanceof Error ? error.message : String(error) });
    } finally {
      unsubscribe();
    }
  });
});

chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());
chrome.runtime.onInstalled.addListener((d) => {
  if (d.reason === "install") chrome.runtime.openOptionsPage();
});
