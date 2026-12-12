# 05. Хранение

Документ с ревизиями — ядро продукта, а не «позже подключим базу» (**P-2**).
Раздел описывает, что и как персистится, чтобы инварианты `02-domain.md`
выполнялись после перезапуска сервера, а не только в памяти.

## 1. Хранилища и их роли

| Хранилище          | Что хранит                                                              | Почему оно                              |
| ------------------ | ----------------------------------------------------------------------- | --------------------------------------- |
| PostgreSQL         | Пользователи, гостевые сессии, документы, ревизии, предложения, события | Транзакции, уникальные индексы, `jsonb` |
| Файловое хранилище | Кэш геометрии участков, готовые экспорты (необязательно)                | Большие объекты вне БД                  |
| Память процесса    | Горячий кэш участков и характеристик (**C-43**)                         | Скорость, потеря допустима              |

- **ST-1.** Истина — PostgreSQL. Кэш в памяти **МОЖЕТ** быть потерян в любой
  момент без потери документа.
- **ST-2.** Redis как обязательная зависимость в v1 не используется: предложения,
  идемпотентность и сессии живут в PostgreSQL с TTL-полями. Кэш в памяти
  достаточен для одного узла.

## 2. Схема

### 2.1. `users`

```text
id             text primary key              -- usr_<ulid>
email          text not null unique
password_hash  text not null                 -- argon2id
display_name   text
created_at     timestamptz not null
deleted_at     timestamptz
```

- **ST-3.** Пароль хранится только как `argon2id`-хеш. Восстановление пароля —
  отдельный поток с одноразовым токеном; сам пароль нигде не логируется.
- **ST-4.** Удаление пользователя — каскадное удаление его документов, ревизий и
  предложений. События аналитики остаются обезличенными (**ST-33**).

### 2.2. `guest_sessions`

```text
id             text primary key              -- guest_<ulid>
token_hash     text not null unique          -- sha256 от токена
created_at     timestamptz not null
last_seen_at   timestamptz not null
expires_at     timestamptz not null
claimed_by     text references users(id)
claimed_at     timestamptz
```

- **ST-5.** Токен гостя хранится только как хеш. Утечка таблицы не даёт доступа к
  чужим документам.
- **ST-6.** `expires_at = last_seen_at + 7 суток` (**I-22**); продлевается при
  каждом авторизованном запросе, но не чаще одного раза в минуту.
- **ST-7.** Истечение сессии удаляет её документы, ревизии и предложения каскадом
  (**I-21**). Это не «мягкая очистка»: после удаления восстанавливать нечего.
- **ST-8.** `claimed_by` заполняется один раз: повторный `claim` другой учётной
  записью — `409 claim_conflict` (**A-12**).

### 2.3. `documents`

```text
id                text primary key             -- doc_<ulid>
owner_id          text not null                -- usr_... | guest_...
status            text not null                -- draft | archived
revision          integer not null default 0   -- последняя применённая
config            jsonb not null               -- RouteConfig целиком
nodes             jsonb not null               -- упорядоченные узлы
segments          jsonb not null               -- геометрия, статистика, состояние
context           jsonb                        -- погода/сезон на момент адаптации
sketch            jsonb                        -- план остатка (не ревизия)
dataset_version   text not null
engine_version    text not null
profile_version   text not null
title             text
created_at        timestamptz not null
updated_at        timestamptz not null
archived_at       timestamptz
```

- **ST-9.** `config` хранится **одним** `jsonb`, а не набором колонок: иначе
  появляется вторая копия бюджета и весов, которая рано или поздно разойдётся с
  первой (**I-13**, **P-23**). Координаты в `config` не дублируются: старт и
  финиш живут в `nodes`.
- **ST-10.** `revision` в строке — единственный источник оптимистичной блокировки:
  `UPDATE ... WHERE id = $1 AND revision = $expected`. Ноль строк —
  `stale_revision` (**A-34**).
- **ST-11.** Геометрия хранится как массив `[lon, lat]` с 6 знаками. При p95
  размере документа > 1 МБ геометрия переезжает в `bytea` с дельта-кодированием,
  интерфейс хранения при этом не меняется.
- **ST-12.** `sketch` — транзитный план пошаговой сборки. Он **НЕ** является
  ревизией и **НЕ** влияет на показ готового документа (**C-22**).
- **ST-13.** Пустой документ хранится так же, как заполненный: `nodes = []`,
  `segments = []`, `revision = 0`. Отдельной таблицы «черновиков» нет.

Индексы:

- `(owner_id, updated_at desc)` — список документов (**A-25**);
- `(owner_id, status, updated_at desc)` — фильтр по состоянию;
- `(status, updated_at)` — сборка мусора.

### 2.4. `document_revisions`

```text
document_id   text not null references documents(id) on delete cascade
number        integer not null
snapshot      jsonb not null        -- полный документ на момент ревизии
operation     jsonb not null        -- {type, params, proposalId}
actor_id      text not null
created_at    timestamptz not null
primary key (document_id, number)
```

- **ST-14.** Ревизии только добавляются. `UPDATE` и `DELETE` по таблице запрещены
  на уровне прав роли приложения (**I-6**).
- **ST-15.** `snapshot` — полный документ, а не дифф. Дифф считается при чтении:
  это дороже по диску, но исключает «побитую цепочку патчей».
- **ST-16.** Ревизия пишется в **той же транзакции**, что и обновление
  `documents`. Иначе возможен документ без ревизии, то есть без undo.
- **ST-17.** `operation` хранит тип и параметры команды, но не свободный текст
  пользователя. Причины отказа — коды из `02-domain.md` §5.

### 2.5. `proposals`

```text
id             text primary key
document_id    text not null references documents(id) on delete cascade
base_revision  integer not null
kind           text not null            -- generation | segment | adaptation
config         jsonb not null           -- конфиг, с которым построено
segment        jsonb                    -- для kind = segment
diff           jsonb                    -- изменения относительно base_revision
warnings       jsonb not null
created_at     timestamptz not null
expires_at     timestamptz not null
cancelled_at   timestamptz
```

- **ST-18.** Предложение **НЕ** является ревизией (**D-1**) и удаляется по
  `expires_at` (30 минут, **A-46**) без следа в истории.
- **ST-19.** `base_revision` проверяется при `apply`/`accept`: если документ ушёл
  вперёд, предложение отклоняется `409 stale_revision`, а не «донакатывается».
- **ST-20.** Активное предложение каждого вида — не более одного
  (**I-10**). Это обеспечивается частичным уникальным индексом
  `(document_id, kind) where cancelled_at is null`: истёкшие помечаются
  отменёнными фоновой задачей до вставки новой. Новая генерация в одной
  транзакции отменяет предыдущую и вставляет новую (**A-41**, **ST-24**).
- **ST-21.** `config` предложения фиксируется: применение не пересчитывает
  маршрут по изменившемуся конфигу.

### 2.6. `proposal_skeletons`

```text
proposal_id   text not null references proposals(id) on delete cascade
skeleton_id   text not null
idx           integer not null            -- 0..4, стабилен
nodes         jsonb not null              -- узлы каркаса
segments      jsonb not null              -- сегменты с полной геометрией
stats         jsonb not null
score         jsonb not null              -- match, coverage, breakdown
forecast      jsonb not null              -- closureKm, retraceKm, retraceShare
seed          bigint not null
primary key (proposal_id, skeleton_id)
unique (proposal_id, idx)
```

- **ST-22.** Каркасы хранятся полным набором узлов и сегментов с геометрией:
  иначе «Подробнее» и «Экспорт» требовали бы повторного вызова движка, то есть
  могли бы вернуть **другой каркас**.
- **ST-23.** Каркас **НЕ** имеет ревизий и не копируется в `documents`, пока не
  применён (**D-2**, **D-3**). Удаление предложения удаляет каркасы каскадом.
- **ST-24.** Две одновременные генерации не оставляют двух активных предложений:
  транзакция сериализуется на документе, старая помечается `cancelled_at`,
  новая вставляется. Полузаменённого набора каркасов не существует.

### 2.7. `document_events`

```text
id             bigserial primary key
document_id    text                     -- может быть null после удаления
owner_id       text not null
event          text not null            -- created | generated | applied | ...
kind           text                     -- generation | segment | adaptation
reason_code    text                     -- для reject
payload        jsonb not null           -- числа и коды, без текста
created_at     timestamptz not null
```

- **ST-25.** Событие пишется в той же транзакции, что и команда. Событие без
  применённой команды запрещено (**P-17**).
- **ST-26.** В `payload` нет свободного текста, координат точнее 500 м и
  идентификаторов других пользователей (**P-37**, **ST-33**).
- **ST-27.** События нужны для метрик из `01-product.md` §8; событие без
  метрики не пишется (**P-34**).

### 2.8. `idempotency_keys`

```text
owner_id           text not null
client_command_id  text not null
request_hash       text not null
response           jsonb
status             text not null          -- in_progress | done | failed
created_at         timestamptz not null
expires_at         timestamptz not null
primary key (owner_id, client_command_id)
```

- **ST-28.** Ключ идемпотентности пишется в транзакции команды. Повтор с тем же
  ключом и тем же `request_hash` возвращает сохранённый ответ (**A-35**);
  другой хеш — `409 idempotency_conflict` (**A-36**).
- **ST-29.** Ключи живут 24 часа и удаляются фоновой задачей. Это не история
  документа.

### 2.9. `operations`

```text
id             text primary key
owner_id       text not null
document_id    text
type           text not null
status         text not null              -- running | succeeded | failed | cancelled
result         jsonb
error          jsonb
created_at     timestamptz not null
updated_at     timestamptz not null
expires_at     timestamptz not null
```

- **ST-30.** Фоновая операция не является ревизией. Её результат применяется
  только отдельной командой (**A-63**).
- **ST-31.** Отменённая операция не оставляет предложения и не меняет документ
  (**A-65**).

## 3. Транзакции и согласованность

- **ST-32.** Одна команда = одна транзакция: проверка `revision`, изменение
  `documents`, вставка `document_revisions`, запись события, ключ
  идемпотентности. Частично применённой команды не существует (**I-11**).
- **ST-33.** События аналитики обезличиваются: `owner_id` заменяется на
  `anon_<hash>` при удалении пользователя или сессии, `document_id` может стать
  `null`.
- **ST-34.** `apply`/`accept` проверяют предложение и документ в одной
  транзакции: между чтением `base_revision` и записью ревизии никто не может
  вклиниться.

## 4. TTL и удержание

| Что                   | Срок                         | Что происходит по истечении         |
| --------------------- | ---------------------------- | ----------------------------------- |
| Гостевая сессия       | 7 суток с последнего запроса | Документы и ревизии удаляются       |
| Предложение           | 30 минут                     | `proposal_expired`, каркасы удалены |
| Ключ идемпотентности  | 24 часа                      | Удаляется, повтор — новая команда   |
| Фоновая операция      | 24 часа                      | Удаляется, ссылка — `404`           |
| События аналитики     | 90 суток                     | Агрегируются и удаляются            |
| Документ пользователя | бессрочно                    | Удаляется только явно (**A-31**)    |
| Ревизии пользователя  | бессрочно                    | Удаляются вместе с документом       |

- **ST-35.** Фоновая задача очистки идемпотентна и не трогает документы,
  ревизии и неистёкшие предложения.
- **ST-36.** Истечение предложения не удаляет документ и не мешает его
  экспорту: экспорт читает сохранённую геометрию (**A-53**).

## 5. Версии данных и движка

- **ST-37.** `dataset_version`, `engine_version` и `profile_version` фиксируются
  в документе при каждой ревизии (**I-9**).
- **ST-38.** Обновление картографических данных **НЕ** меняет сохранённые
  документы и **НЕ** удаляет активные предложения (**C-44**). Новые запросы
  используют новую версию, старые показываются как есть (**P-20**).
- **ST-39.** Кэш участков инвалидируется по смене версии данных; документы — нет.

## 6. Резервное копирование и миграции

- **ST-40.** PostgreSQL с ежедневным полным бэкапом и WAL: восстановление на
  момент времени, а не «последний дамп».
- **ST-41.** Миграции — только вперёд, с обратной совместимостью на один релиз.
  Удаление колонки — отдельным релизом после того, как код перестал её читать.
- **ST-42.** Тестовая база создаётся миграциями с нуля; ручные правки схемы
  запрещены.
