# 5. Архітектура

## Шари (гексагональна архітектура + DDD)
```mermaid
flowchart TB
  subgraph Entry["entrypoints (Composition Root)"]
    BG[background.ts]
    CT[content.ts]
    OP[options.ts]
  end
  subgraph Pres["presentation"]
    CC[ContentController]
    RV[ReportView]
    HL[Highlighter]
  end
  subgraph App["application"]
    H1[CheckFactsHandler<br/>команда]
    Q1[GetFactCheckReport / ListRecentChecks<br/>запити]
    P[Порти: ClaimExtractor, IndependentAnswerer,<br/>KnowledgeSource, Judge, ModelCatalog…]
  end
  subgraph Dom["domain"]
    AG[FactCheck, ProviderSettings]
    DS[VerdictPolicy, ConsistencyAnalyzer]
  end
  subgraph Infra["infrastructure (адаптери)"]
    LLM[OpenAiCompatibleClient + Llm*Adapters]
    WK[WikipediaKnowledgeSource]
    RP[Chrome*Repository]
    SA[ChatSiteAdapters]
  end
  Entry --> Pres & App & Infra
  Pres --> App
  App --> Dom
  Infra -. реалізує .-> P
  Infra --> Dom
```

**Правило залежностей:** `domain` ні від чого не залежить; `application` залежить лише від `domain` і власних портів; `infrastructure` реалізує порти. Правило **перевіряє ESLint** (`no-restricted-imports`, `no-restricted-globals` для `domain` і `application`): спроба імпортувати `chrome`, `fetch` чи інфраструктуру в домен ламає збірку CI.

## Структура коду
```
src/
├── shared/                     Shared Kernel
│   ├── domain/                 AggregateRoot, DomainEvent, DomainError
│   ├── application/            EventBus
│   ├── infrastructure/         OpenAiCompatibleClient (ACL)
│   └── messaging/              контракт content ↔ background (Published Language)
├── factChecking/               Core Domain
│   ├── domain/                 FactCheck, Claim, Evidence, Verdict, події, сервіси, репозиторій
│   ├── application/            ports, commands/, queries/, ProgressNarrator
│   └── infrastructure/         llm/, knowledge/, persistence/
├── settings/                   Supporting: ProviderSettings + handlers + chrome.storage
├── chatIntegration/            Supporting: ChatTurn, ACL сайтів, UI на сторінці
└── entrypoints/                background / content / options — збирання залежностей
```

## CQRS
| Сторона | Що | Приклад |
|---|---|---|
| Команди (запис) | Змінюють агрегати, публікують події | `CheckFactsHandler`, `SaveSettingsHandler`, `TestConnectionHandler` |
| Запити (читання) | Повертають DTO, нічого не змінюють | `GetFactCheckReportHandler`, `ListRecentChecksHandler`, `ListModelsHandler` |
| Модель читання | Плоский `FactCheckReport` для UI | `projectReport()` |

UI ніколи не отримує агрегат, лише проєкцію `FactCheckReport`.

## Застосовані патерни
| Патерн | Де | Навіщо |
|---|---|---|
| Aggregate, Entity, Value Object | `FactCheck`, `Claim`, `Verdict`, `Evidence`, `ProviderSettings` | Інваріанти в одному місці |
| Domain Service | `VerdictPolicy`, `ConsistencyAnalyzer` | Логіка, що не належить одній сутності |
| Domain Events + Observer | `events.ts`, `EventBus` | Прогрес у UI без зв'язку домену з UI |
| Repository | `FactCheckRepository`, `SettingsRepository` | Домен не знає про `chrome.storage` |
| Factory Method | `FactCheck.start`, `Claim.create`, `Verdict.of` | Створення лише валідних об'єктів |
| State Machine | статуси `FactCheck` | Строгий порядок кроків |
| Ports & Adapters | `application/ports.ts` + `infrastructure/*` | Заміна LLM / джерела знань без змін домену |
| Anti-Corruption Layer | `OpenAiCompatibleClient`, `ChatSiteAdapters`, `WikipediaKnowledgeSource` | Ізоляція чужих моделей і нестабільного DOM |
| Strategy | `SelectorChatSiteAdapter` для кожного сайту | Новий сайт = один рядок |
| Command / Query Handler | `*Handler` | CQRS |
| Composition Root / DI | `entrypoints/*` | Залежності збираються в одному місці |
| Memento (snapshot) | `toSnapshot` / `restore` | Збереження агрегату в сховище |

## Розгортання
```mermaid
flowchart LR
  subgraph Chrome["Браузер користувача"]
    CS[content.js<br/>на сторінці чату] <-- port --> SW[background.js<br/>service worker]
    OPT[options.html] --> ST[(chrome.storage.local<br/>налаштування)]
    SW --> ST
    SW --> SS[(chrome.storage.session<br/>історія)]
  end
  SW -- HTTPS --> G[Groq / Gemini / OpenRouter]
  SW -- HTTP localhost --> O[Ollama]
  SW -- HTTPS --> W[uk/en.wikipedia.org]
```
Власного сервера немає. Розширення спілкується лише з обраним постачальником і Вікіпедією.
