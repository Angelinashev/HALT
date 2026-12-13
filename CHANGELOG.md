# Changelog

Формат — [Keep a Changelog](https://keepachangelog.com/uk/1.1.0/), версії — [SemVer](https://semver.org/lang/uk/).

## [Unreleased]
### Заплановано
- Контекст `AuthorshipDetection`: режим «Хто написав?» (детектор AI-тексту на xlm-roberta).

## [0.2.1] — 2026-12-13
### Змінено
- Нова назва проєкту: **HALT** (HALlucination Tracker), новий значок.

## [0.2.0] — 2026-12-13
### Змінено
- Повна перебудова на TypeScript за DDD: контексти `FactChecking`, `Settings`, `ChatIntegration`; гексагональна архітектура; CQRS-lite.
### Додано
- Доменна `VerdictPolicy`: вердикт не може бути впевненішим за докази.
- `ConsistencyAnalyzer`: узгодженість незалежних відповідей (нормалізація, вкладеність, Левенштейн).
- Історія перевірок у налаштуваннях.
- Unit-тести (Vitest, ~98 % domain + application) та e2e-тест у Chrome (Playwright).
- Документація: бачення, вимоги, варіанти використання, доменна модель, архітектура, ADR.
- CI в GitHub Actions; автоматичні релізи за тегом.
### Виправлено
- Підсвітка цитат, що перетинають жирний шрифт або складаються з 1–2 слів.

## [0.1.0] — 2026-12-13
### Додано
- Перший прототип: кнопка перевірки в ChatGPT, Claude, Gemini; перевірка виділеного тексту; Groq / Gemini / Ollama.
