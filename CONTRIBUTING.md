# Як долучитися

## Гілки (GitHub Flow)
- `main` — завжди робочий стан, захищена гілка, зміни лише через Pull Request.
- `feat/<коротко>`, `fix/<коротко>`, `docs/<коротко>` — робочі гілки від `main`.
- Релізи — теги `vX.Y.Z` (Semantic Versioning); тег автоматично публікує zip у GitHub Releases.

## Коміти (Conventional Commits)
```
<тип>(<контекст>): <що зроблено>
```
Типи: `feat`, `fix`, `refactor`, `test`, `docs`, `ci`, `chore`. Контекст — обмежений контекст або шар: `factChecking`, `settings`, `chatIntegration`, `shared`, `domain`.

Приклади:
```
feat(factChecking): add consistency-based verdict policy
fix(chatIntegration): highlight quotes that cross <b> tags
docs(adr): record decision on OpenAI-compatible ACL
```

## Правила архітектури
- Нова бізнес-логіка йде в `domain`: агрегат, Value Object або доменний сервіс. Не в handler і не в UI.
- `domain` і `application` не імпортують `infrastructure` і не використовують `chrome`, `fetch`, `document`, `window` (контролює ESLint).
- Нова зовнішня система = новий **порт** в `application/ports.ts` + **адаптер** в `infrastructure`.
- Терміни в коді й документації — з [єдиної мови](docs/04-domain-model.md#єдина-мова-ubiquitous-language).
- Суттєве архітектурне рішення = новий ADR у `docs/adr/`.

## Definition of Done
- [ ] `npm run check` зелений (typecheck, lint, unit-тести)
- [ ] Нова поведінка домену покрита тестами за схемою Arrange–Act–Assert
- [ ] Покриття domain + application ≥ 85 %
- [ ] Для змін UI: `npm run e2e` зелений або ручна перевірка з чек-листа в [docs/06-testing.md](docs/06-testing.md)
- [ ] Оновлено документацію / вимоги / CHANGELOG, якщо змінилась поведінка
- [ ] PR пройшов рев'ю
