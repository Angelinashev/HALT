/** Сторінка налаштувань: власний Composition Root (сторінки розширення мають доступ до storage і мережі). */
import { OpenAiCompatibleClient } from "../shared/infrastructure/OpenAiCompatibleClient";
import { ListRecentChecksHandler } from "../factChecking/application/queries/FactCheckQueries";
import { ChromeSessionFactCheckRepository } from "../factChecking/infrastructure/persistence/FactCheckRepositories";
import { ICON, esc } from "../chatIntegration/presentation/ReportView";
import type { ProviderKind, ProviderSettingsProps } from "../settings/domain/ProviderSettings";
import {
  GetSettingsHandler,
  ListModelsHandler,
  SaveSettingsHandler,
  TestConnectionHandler,
} from "../settings/application/SettingsHandlers";
import {
  ChromeStorageSettingsRepository,
  LlmProviderGateway,
} from "../settings/infrastructure/SettingsInfrastructure";

const repo = new ChromeStorageSettingsRepository();
const gateway = new LlmProviderGateway(new OpenAiCompatibleClient());
const getSettings = new GetSettingsHandler(repo);
const saveSettings = new SaveSettingsHandler(repo);
const listModels = new ListModelsHandler(repo, gateway);
const testConnection = new TestConnectionHandler(repo, gateway);
const recentChecks = new ListRecentChecksHandler(new ChromeSessionFactCheckRepository());

const $ = <T extends HTMLElement = HTMLInputElement>(id: string) => document.getElementById(id) as T;

const HOWTO: Record<ProviderKind, string> = {
  groq: 'Зайдіть на <a href="https://console.groq.com/keys" target="_blank">console.groq.com/keys</a>, увійдіть через Google і натисніть «Create API Key». Картка не потрібна.',
  gemini:
    'Зайдіть на <a href="https://aistudio.google.com/apikey" target="_blank">aistudio.google.com/apikey</a> і створіть ключ. На безкоштовному тарифі Google може використовувати запити для покращення своїх моделей.',
  ollama:
    'Встановіть <a href="https://ollama.com" target="_blank">Ollama</a>, виконайте в терміналі <code>ollama pull qwen2.5:7b</code>. Якщо розширення пише про помилку з\'єднання, запустіть Ollama зі змінною <code>OLLAMA_ORIGINS=chrome-extension://*</code>.',
  custom: "Будь-який сервер з OpenAI-сумісним API (/chat/completions), наприклад OpenRouter.",
};

function status(text: string, ok?: boolean): void {
  const el = $("status");
  el.innerHTML = text;
  el.className = ok === undefined ? "" : ok ? "ok" : "bad";
}

function readForm(): ProviderSettingsProps {
  return {
    provider: $<HTMLSelectElement>("provider").value as ProviderKind,
    apiKey: $("apiKey").value,
    customEndpoint: $("baseUrl").value,
    model: $("model").value,
    sampleCount: Number($<HTMLSelectElement>("samples").value),
    useKnowledgeBase: $("useWiki").checked,
  };
}

function refreshVisibility(): void {
  const p = $<HTMLSelectElement>("provider").value as ProviderKind;
  $("howto").innerHTML = HOWTO[p];
  $("keyWrap").style.display = p === "ollama" ? "none" : "";
  $("urlWrap").style.display = p === "custom" ? "" : "none";
}

/** Зберігає форму; повертає false і показує помилку домену, якщо дані некоректні. */
async function saveForm(): Promise<boolean> {
  try {
    await saveSettings.execute(readForm());
    return true;
  } catch (e) {
    status("⚠️ " + (e as Error).message, false);
    return false;
  }
}

async function guarded(action: () => Promise<void>): Promise<void> {
  try {
    await action();
  } catch (e) {
    status("⚠️ " + (e as Error).message, false);
  }
}

async function renderHistory(): Promise<void> {
  const reports = await recentChecks.execute({ limit: 10 }).catch(() => []);
  $("history").innerHTML = reports.length
    ? reports
        .map((r) => {
          const s = r.summary;
          const when = new Date(r.startedAt).toLocaleString("uk-UA");
          const state =
            r.status === "failed"
              ? `⚠️ ${esc(r.failureReason)}`
              : `${ICON.supported} ${s.supported} ${ICON.uncertain} ${s.uncertain} ${ICON.contradicted} ${s.contradicted}`;
          return `<div class="hist"><div class="hist-meta">${when} · ${state}</div><div>${esc(r.answerPreview)}</div></div>`;
        })
        .join("")
    : '<div class="hint">Ще немає перевірок у цій сесії браузера.</div>';
}

async function init(): Promise<void> {
  const s = await getSettings.execute();
  $<HTMLSelectElement>("provider").value = s.provider;
  $("apiKey").value = s.apiKey;
  $("baseUrl").value = s.customEndpoint;
  $("model").value = s.model;
  $<HTMLSelectElement>("samples").value = String(s.sampleCount);
  $("useWiki").checked = s.useKnowledgeBase;
  refreshVisibility();
  await renderHistory();
}

$<HTMLSelectElement>("provider").onchange = () => {
  refreshVisibility();
  $("model").value = "";
  $("models").innerHTML = "";
};

$<HTMLButtonElement>("load").onclick = () =>
  guarded(async () => {
    if (!(await saveForm())) return;
    status("Завантажую список моделей…");
    const models = await listModels.execute();
    $("models").innerHTML = models.map((m) => `<option value="${esc(m)}">`).join("");
    status(`Знайдено моделей: ${models.length}. Клацніть у поле «Модель», щоб обрати.`, true);
    $("model").focus();
  });

$<HTMLButtonElement>("save").onclick = () =>
  guarded(async () => {
    if (await saveForm())
      status(
        "✅ Збережено. Відкрийте ChatGPT, Claude чи Gemini: під відповідями з'явиться кнопка перевірки.",
        true,
      );
  });

$<HTMLButtonElement>("test").onclick = () =>
  guarded(async () => {
    if (!(await saveForm())) return;
    status("Перевіряю…");
    await testConnection.execute();
    status("✅ Модель відповідає, все готово!", true);
  });

chrome.storage.session.onChanged?.addListener(() => void renderHistory());
void init();
