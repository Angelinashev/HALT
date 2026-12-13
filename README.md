# 🛑 HALT — Hallucination Tracker

[![CI](https://github.com/Angelinashev/HALT/actions/workflows/ci.yml/badge.svg)](https://github.com/Angelinashev/HALT/actions/workflows/ci.yml)
![Manifest V3](https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6)
![Architecture](https://img.shields.io/badge/architecture-DDD%20%2B%20Hexagonal-8B5CF6)
![License](https://img.shields.io/badge/license-MIT-green)

**HALT** (HALlucination Tracker) — розширення для браузера, яке **зупиняє галюцинації AI прямо в чаті**. Під кожною відповіддю ChatGPT, Claude чи Gemini з'являється кнопка «🔍 Перевірити»: розширення виділяє факти, **перепитує модель** про кожен із них, звіряє з **Вікіпедією** і підсвічує результат у тексті.

🟢 підтверджено · 🟡 модель вгадує · 🔴 схоже на помилку

![Перевірка в чаті](docs/images/check-in-chat.png)

## Як це працює
Коли модель не знає відповіді, вона не мовчить, а **вгадує**, і звучить так само впевнено. Але вгадування видно: якщо поставити те саме питання кілька разів, відповіді розходяться.

1. **Виділення фактів:** дати, імена, числа, події (до 8).
2. **Незалежні повтори:** модель отримує лише питання про факт, без своєї попередньої відповіді, 1–5 разів.
3. **Джерело знань:** пошук у Вікіпедії мовою відповіді.
4. **Вердикт + доменна політика:** вердикт перевіряльника не може бути впевненішим за докази ([ADR-0003](docs/adr/0003-verdict-policy.md)).

## Безкоштовно
| Постачальник | Що треба |
|---|---|
| **Groq** (рекомендовано) | Безкоштовний ключ на [console.groq.com/keys](https://console.groq.com/keys), без картки |
| **Google Gemini** | Ключ на [aistudio.google.com/apikey](https://aistudio.google.com/apikey) |
| **Ollama** | Модель на власному ПК, без інтернету й ключів |
| Інший | Будь-який OpenAI-сумісний сервер (OpenRouter тощо) |

## Встановлення
**З готового архіву:** завантажте `halt-vX.Y.Z.zip` з [Releases](../../releases), розпакуйте, відкрийте `chrome://extensions`, увімкніть «Режим розробника» → «Завантажити розпаковане» → папка `halt`.

**Зі сирців:**
```bash
npm install
npm run build        # результат у dist/
```
Далі `chrome://extensions` → «Завантажити розпаковане» → `dist/`.

## Розробка
```bash
npm run watch        # перезбирання при змінах
npm run check        # typecheck + lint + unit-тести (як у CI)
npm run test:coverage
npm run e2e          # наскрізний тест у справжньому Chrome
npm run package      # zip для релізу
```

## Архітектура
Domain-Driven Design + гексагональна архітектура + CQRS-lite.

```
src/
├── factChecking/   Core Domain: агрегат FactCheck, VerdictPolicy, ConsistencyAnalyzer
├── settings/       Supporting: ProviderSettings (Groq / Gemini / Ollama / custom)
├── chatIntegration/ Supporting: ACL до розмітки ChatGPT, Claude, Gemini + UI
├── shared/         Shared Kernel, ACL до OpenAI-сумісних API, контракт повідомлень
└── entrypoints/    Composition Root: background, content, options
```
Межі шарів контролює ESLint: домен не може імпортувати інфраструктуру чи звертатися до `chrome`/`fetch`.

## Документація
| Розділ | |
|---|---|
| [1. Бачення](docs/01-vision.md) | проблема, стейкхолдери, цілі |
| [2. Вимоги](docs/02-requirements.md) | FR / NFR, MoSCoW, трасування до коду й тестів |
| [3. Варіанти використання](docs/03-use-cases.md) | UC-1…UC-5, діаграма послідовності |
| [4. Доменна модель](docs/04-domain-model.md) | єдина мова, контексти, карта контекстів, агрегати, інваріанти, події |
| [5. Архітектура](docs/05-architecture.md) | шари, CQRS, патерни, розгортання |
| [6. Тестування](docs/06-testing.md) | піраміда тестів, покриття, ручний чек-лист |
| [ADR](docs/adr/README.md) | архітектурні рішення |
| [Як долучитися](CONTRIBUTING.md) | гілки, коміти, Definition of Done |

## Обмеження
- Перевіряльник — теж AI, тому він може помилятися. Важливе перевіряйте за посиланням.
- Сайти чатів змінюють розмітку; селектори зібрано в одному файлі `src/chatIntegration/infrastructure/ChatSiteAdapters.ts`.
- Безкоштовні тарифи мають ліміти на хвилину, тому при частих перевірках треба трохи зачекати.

## Ліцензія
[MIT](LICENSE)
