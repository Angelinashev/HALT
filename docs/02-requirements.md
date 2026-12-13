# 2. Вимоги

Пріоритети за MoSCoW: **M** — must, **S** — should, **C** — could.

## Функціональні вимоги
| ID | Вимога | Пріор. | Де реалізовано | Тести |
|---|---|---|---|---|
| FR-1 | Під кожною відповіддю ChatGPT, Claude, Gemini показувати кнопку перевірки | M | `ChatSiteAdapters`, `ContentController` | `ChatIntegration.test.ts`, e2e |
| FR-2 | Виділяти до 8 перевірюваних фактів з відповіді | M | `FactCheck.recordClaims`, `LlmClaimExtractor` | `FactCheck.test.ts` |
| FR-3 | Незалежно перепитувати модель N разів (1–5) про кожен факт | M | `CheckFactsHandler`, `LlmIndependentAnswerer` | `CheckFactsHandler.test.ts` |
| FR-4 | Звіряти факти з Вікіпедією мовою відповіді (можна вимкнути) | S | `WikipediaKnowledgeSource` | `Adapters.test.ts` |
| FR-5 | Вердикт: підтверджено / вгадування / помилка, з поясненням і доказами | M | `Verdict`, `VerdictPolicy`, `LlmJudge` | `VerdictPolicy.test.ts` |
| FR-6 | Вердикт не може бути впевненішим за докази | M | `VerdictPolicy` | `VerdictPolicy.test.ts`, `FactCheck.test.ts` |
| FR-7 | Підсвічувати факти в тексті відповіді; клік по пункту → перехід до місця | M | `Highlighter`, `ReportView` | `ChatIntegration.test.ts`, e2e |
| FR-8 | Перевіряти виділений текст на будь-якому сайті | S | `ContentController` | e2e |
| FR-9 | Обирати постачальника: Groq, Gemini, Ollama, власний сервер | M | `ProviderSettings` | `ProviderSettings.test.ts` |
| FR-10 | Завантажувати список моделей і перевіряти з'єднання | S | `ListModelsHandler`, `TestConnectionHandler` | `SettingsHandlers.test.ts`, e2e |
| FR-11 | Показувати хід перевірки (прогрес) | S | доменні події → `ProgressNarrator` | `CheckFactsHandler.test.ts` |
| FR-12 | Історія останніх перевірок у межах сесії браузера | C | `ListRecentChecksHandler` | `CheckFactsHandler.test.ts`, e2e |

## Нефункціональні вимоги
| ID | Вимога |
|---|---|
| NFR-1 | **Вартість:** працює на безкоштовних тарифах; на 429 — автоматичні повтори з паузою |
| NFR-2 | **Приватність:** ключ API лише в `chrome.storage.local`, ніде не логується (`ApiKey.masked()`) |
| NFR-3 | **Надійність:** збій Вікіпедії або частини повторних запитів не зриває перевірку |
| NFR-4 | **Ізоляція UI:** інтерфейс у Shadow DOM, стилі сайту й розширення не змішуються |
| NFR-5 | **Супровід:** зміни розмітки сайтів чатів правляться в одному файлі (ACL) |
| NFR-6 | **Якість:** покриття domain + application тестами ≥ 85 % рядків (контролює CI) |
| NFR-7 | **Локалізація:** інтерфейс і повідомлення про помилки українською |
| NFR-8 | **Сумісність:** Chrome / Edge / Brave ≥ 116, Manifest V3 |
