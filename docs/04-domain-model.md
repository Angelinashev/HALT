# 4. Доменна модель (DDD)

## Єдина мова (Ubiquitous Language)
| Термін | Значення | У коді |
|---|---|---|
| Перевірка | Один запуск перевірки однієї відповіді AI | `FactCheck` |
| Твердження | Окремий перевірюваний факт із відповіді | `Claim` |
| Цитата | Точний фрагмент відповіді, де сказано твердження | `Claim.quote` |
| Незалежна відповідь | Відповідь моделі на питання про факт, отримана без бачення відповіді AI | `Evidence.independentAnswers` |
| Узгодженість | Частка незалежних відповідей, що збігаються з найпопулярнішою | `ConsistencyAnalyzer.agreement` |
| Вгадування | Стан, коли незалежні відповіді розходяться | `uncertain` + `consistency` |
| Джерело знань | Зовнішній довідник (Вікіпедія) | `KnowledgeSource`, `KnowledgeExcerpt` |
| Докази | Незалежні відповіді + уривок джерела знань | `Evidence` |
| Вердикт | Підтверджено / вгадування / помилка + причина + на чому ґрунтується | `Verdict` |
| Перевіряльник | Модель, що виконує перевірку (Groq, Gemini, Ollama…) | `ProviderSettings` |
| Хід розмови | Пара «питання → відповідь» із чату | `ChatTurn` |

## Обмежені контексти (Bounded Contexts)
| Контекст | Тип | Відповідальність |
|---|---|---|
| **FactChecking** | Core domain | Життєвий цикл перевірки, правила вердиктів |
| **Settings** | Supporting | Постачальник, модель, ключ, параметри |
| **ChatIntegration** | Supporting (ACL) | Розмітка сайтів чатів → `ChatTurn`; UI на сторінці |
| LLM-провайдери, Вікіпедія | Зовнішні системи | Інтегруються через ACL-адаптери |

## Карта контекстів (Context Map)
```mermaid
flowchart TB
  subgraph Browser page
    CI[ChatIntegration<br/>ACL до DOM чатів]
  end
  subgraph Background service worker
    FC[FactChecking<br/>Core Domain]
    ST[Settings<br/>Supporting]
  end
  EXT1[(ChatGPT / Claude / Gemini DOM)]
  EXT2[(OpenAI-сумісні LLM API)]
  EXT3[(MediaWiki API)]
  EXT1 -- ACL: ChatSiteAdapter --> CI
  CI -- Published Language:<br/>ChatTurn + FactCheckReport --> FC
  ST -- Customer/Supplier:<br/>CheckOptions, ProviderSettings --> FC
  FC -- ACL: OpenAiCompatibleClient --> EXT2
  FC -- ACL: WikipediaKnowledgeSource --> EXT3
```

- **ChatIntegration → FactChecking:** спілкуються лише через опубліковану мову (`shared/messaging/contract.ts`): сторінка надсилає `ChatTurn`, отримує `FactCheckReport`. Агрегати сторінка не бачить.
- **Anti-Corruption Layers:** нестабільна розмітка сайтів, різні формати API моделей і «брудний» JSON перекладаються на доменні поняття на межі системи.

## Агрегат FactCheck
```mermaid
classDiagram
  class FactCheck {
    <<Aggregate Root>>
    +FactCheckId id
    +string question
    +string answer
    +FactCheckStatus status
    +string language
    +start()$ FactCheck
    +recordClaims(drafts, language)
    +attachEvidence(map)
    +judge(rawVerdicts, policy)
    +fail(reason)
    +summary() VerdictSummary
  }
  class Claim {
    <<Entity>>
    +ClaimId id
    +string statement
    +string quote
    +string question
    +string searchQuery
  }
  class Evidence {
    <<Value Object>>
    +string[] independentAnswers
    +KnowledgeExcerpt knowledge
  }
  class KnowledgeExcerpt {
    <<Value Object>>
    +title, url, text
  }
  class Verdict {
    <<Value Object>>
    +VerdictKind kind
    +string reason
    +EvidenceSource source
  }
  class VerdictPolicy {
    <<Domain Service>>
    +reconcile(raw, evidence) Verdict
  }
  class ConsistencyAnalyzer {
    <<Domain Service>>
    +agreement(answers) number
  }
  FactCheck "1" *-- "0..8" Claim
  Claim o-- "0..1" Evidence
  Claim o-- "0..1" Verdict
  Evidence o-- "0..1" KnowledgeExcerpt
  VerdictPolicy ..> ConsistencyAnalyzer
  FactCheck ..> VerdictPolicy
```

### Життєвий цикл
```mermaid
stateDiagram-v2
  [*] --> started: start()
  started --> claimsExtracted: recordClaims() [є факти]
  started --> completed: recordClaims() [фактів немає]
  claimsExtracted --> evidenceCollected: attachEvidence() [для кожного факту]
  evidenceCollected --> completed: judge(policy)
  started --> failed: fail()
  claimsExtracted --> failed: fail()
  evidenceCollected --> failed: fail()
  completed --> [*]
  failed --> [*]
```

### Інваріанти
1. Текст для перевірки ≥ 20 символів; обрізається до 8000.
2. Не більше 8 тверджень, ідентифікатори 1..n, порожні відкидаються.
3. Кроки йдуть строго за станами автомата (інакше `DomainError`).
4. Докази зібрані для **кожного** твердження.
5. Вердикт виноситься лише за наявності доказів.
6. **Кожен вердикт проходить через `VerdictPolicy`**: не може бути впевненішим за докази.
7. Завершену перевірку не можна провалити чи змінити.

### Політика вердиктів (головне бізнес-правило)
Перевіряльник — теж LLM, тож він може «послатися» на Вікіпедію, якої не бачив. Тому:
1. `uncertain` приймається завжди.
2. Посилання на джерело знань приймається, лише якщо уривок справді є в доказах.
3. Інакше вердикт тримається на узгодженості: якщо незалежні відповіді збігаються рідше ніж у ⅔ випадків, це **вгадування** → `uncertain`.

## Доменні події
| Подія | Коли | Хто слухає |
|---|---|---|
| `FactCheckStarted` | Створено перевірку | прогрес у UI |
| `ClaimsExtracted` | Виділено N фактів | прогрес у UI |
| `EvidenceCollected` | Зібрано докази | прогрес у UI |
| `FactCheckCompleted` | Винесено вердикти | — (результат надсилається звітом) |
| `FactCheckFailed` | Збій | — (помилка надсилається клієнту) |

## Агрегат ProviderSettings (контекст Settings)
Value Objects: `Endpoint` (коректний http(s) URL), `ApiKey` (ніколи не показується повністю), `SampleCount` (1–5).
Інваріанти: Groq і Gemini потребують ключа; власний сервер потребує адреси; перевірка можлива лише з обраною моделлю.
