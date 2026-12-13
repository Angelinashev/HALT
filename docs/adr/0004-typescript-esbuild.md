# ADR-0004. TypeScript (strict) + esbuild + Vitest

**Статус:** прийнято

## Контекст
Content scripts Manifest V3 не підтримують ES-модулі напряму. Доменна модель із Value Objects і станами виграє від статичних типів.

## Рішення
- TypeScript у режимі `strict` + `noUncheckedIndexedAccess`.
- `esbuild` збирає три точки входу (`background`, `content`, `options`) у `dist/` за мілісекунди.
- `Vitest` для unit-тестів (jsdom для DOM), `Playwright` для e2e у справжньому Chrome.

## Наслідки
- ➕ Помилки типів ловляться до запуску; швидкий цикл розробки (`npm run watch`).
- ➖ Для встановлення потрібна збірка; готовий zip публікується в GitHub Releases.
