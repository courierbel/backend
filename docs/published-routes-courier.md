# Published routes — API для курьера

Работа курьера с **опубликованными** маршрутами: списки, самозахват, отметка прибытия.

Админ — [`published-routes.md`](./published-routes.md).  
Клиент — [`published-routes-customer.md`](./published-routes-customer.md).  
Публичная ссылка получателя — [`public-delivery-track.md`](./public-delivery-track.md).  
Геолокация (отправка позиции) — [`courier-tracking.md`](./courier-tracking.md).  
Смена / heartbeat — [`courier-presence-courier.md`](./courier-presence-courier.md).

Все запросы требуют JWT (роль **COURIER**):

```http
Authorization: Bearer <access_token>
Content-Type: application/json
```

Базовый путь: `/routes`. Участвуют только `published: true`.

Нет профиля курьера у user → **403**.

---

## Поле `courierId` на маршруте

| Значение | Смысл для курьера |
| --- | --- |
| `null` | Свободен — можно `claim` |
| свой id | Уже ваш (claim идемпотентен) |
| чужой id | Занят — `claim` → **409** |

---

## Эндпоинты (обзор)

| Метод | Путь | Назначение |
| --- | --- | --- |
| `GET` | `/routes/available` | Свободные доставки (`courierId = null`) |
| `GET` | `/routes/in-progress` | В работе (свои; ≥1 waypoint без `actualArrivalTime`) |
| `GET` | `/routes/completed` | Выполненные (свои; у всех waypoints есть `actualArrivalTime`) |
| `GET` | `/routes/courier/:id` | Детали маршрута (свободный или свой) |
| `POST` | `/routes/:id/claim` | Взять маршрут на себя |
| `POST` | `/routes/:routeId/waypoints/:waypointId/arrival` | Отметить прибытие (время = now) |

Query-фильтры списков (`page`, `limit`, даты…) — те же, что у клиентских/админских списков: см. [`published-routes.md`](./published-routes.md#query-фильтры-списков).

Особо для курьера (окно смены / завершённые за период):

| Параметр | Тип | Описание |
| --- | --- | --- |
| `courierShiftStartFrom` / `courierShiftStartTo` | ISO **datetime** | Завершённые маршруты в окне; **с точным временем** (не обрезается до суток) |

Правила (`courierShiftStart*`):

1. Все waypoints посещены (`actualArrivalTime != null`).
2. Хотя бы один `actualArrivalTime` ∈ `[from, to]` (открытые границы допустимы).
3. Ни один `actualArrivalTime` не позже `courierShiftStartTo` (если `to` задан).

Типично на `GET /routes/completed` вместе с `lastShift` курьера:

```http
GET /routes/completed?courierShiftStartFrom=2026-10-05T08:00:00.000Z&courierShiftStartTo=2026-10-05T20:00:00.000Z
Authorization: Bearer <courier_token>
```

---

## Списки

### Доступные

```http
GET /routes/available
```

`courierId IS NULL` — можно забрать через `POST /routes/:id/claim`.

### В работе

```http
GET /routes/in-progress
```

`courierId = текущий курьер` и есть хотя бы один waypoint с `actualArrivalTime = null`.

### Выполненные

```http
GET /routes/completed
```

`courierId = текущий курьер`, есть waypoints, и **ни у одного** waypoint `actualArrivalTime` не `null`.

Ответ — **пагинированный** объект:

```json
{
  "items": [ /* RouteResponse[] */ ],
  "total": 0,
  "page": 1,
  "limit": 1000,
  "totalPages": 0
}
```

`page` / `limit` — из query (по умолчанию `page=1`, `limit=1000`).

Можно сузить по окну смены через `courierShiftStartFrom` / `courierShiftStartTo` (см. выше).

Shape элемента — в [`published-routes.md`](./published-routes.md#ответ-routeresponse-кратко). В курьерских ответах у waypoints **нет** `publicAccessToken`.

---

## Детали маршрута

```http
GET /routes/courier/:id
```

Полный `RouteResponse` для **published**-маршрута, если:

- `courierId IS NULL` (доступен для claim), **или**
- `courierId` = текущий курьер (в работе / выполненный).

Чужой назначенный / draft / несуществующий → **404**.

| HTTP | Когда |
| --- | --- |
| 403 | Нет профиля курьера |
| 404 | Маршрут недоступен этому курьеру |

---

## Самозахват (`claim`)

```http
POST /routes/:id/claim
```

Body: нет. Курьер берётся из JWT (`user.courier.id`). Требуется `shiftStatus = ONLINE`.

| Состояние маршрута | Результат |
| --- | --- |
| `courierId === null` | Назначается текущий курьер → **200** |
| `courierId === я` | Идемпотентно → **200** (без изменений) |
| `courierId === другой` | **409** Conflict |
| не published | **400** |
| нет профиля courier у user | **403** |

**200** — `RouteResponse`.

| HTTP | Когда |
| --- | --- |
| 400 | Маршрут не опубликован / курьер не ONLINE |
| 403 | Нет профиля курьера |
| 404 | Маршрут не найден |
| 409 | Уже назначен другому курьеру |

---

## Отметить прибытие на waypoint

```http
POST /routes/:routeId/waypoints/:waypointId/arrival
```

Body: нет. Сервер всегда пишет текущее время. Ручной `actualArrivalTime` курьеру недоступен (это делает ADMIN — см. published-routes).

Условия: published, курьер `ONLINE`, маршрут назначен **этому** курьеру, waypoint принадлежит маршруту. Для DELIVERY/RETURN все PICKUP должны быть уже посещены.

**200** — полный `RouteResponse`.

| HTTP | Когда |
| --- | --- |
| 400 | Маршрут не опубликован / курьер не ONLINE / сначала нужен PICKUP |
| 403 | Нет профиля курьера / маршрут не ваш |
| 404 | Маршрут или waypoint не найден |

После заполнения `actualArrivalTime` у всех waypoints маршрут попадает в `GET /routes/completed`. В этот момент курьеру один раз начисляется вознаграждение (`REWARD`) и транзакция привязывается к маршруту (`rewardTransactionId`).

---

## Типичный сценарий на фронте

```ts
// 1. Свободные заказы
const available = await api.get('/routes/available', {
  params: { page: 1, limit: 20 },
});

// Детали перед claim
const detail = await api.get(`/routes/courier/${routeId}`);

// 2. Взять заказ
try {
  const route = await api.post(`/routes/${routeId}/claim`);
} catch (e) {
  // 409 — уже занят
  // 400 — ещё черновик / не published
}

// 3. В работе
const inProgress = await api.get('/routes/in-progress');

// Детали своего заказа
const mine = await api.get(`/routes/courier/${routeId}`);

// 4. Прибытие на точку
await api.post(`/routes/${routeId}/waypoints/${waypointId}/arrival`);

// 5. Выполненные за текущую смену (пагинированный ответ)
const { data: completedPage } = await api.get('/routes/completed', {
  params: {
    courierShiftStartFrom: lastShift.startAt,
    courierShiftStartTo: lastShift.endAt ?? new Date().toISOString(),
  },
});
const completed = completedPage.items;
```

Отправка GPS во время рейса: `POST /courier-tracking/me/location` — [`courier-tracking.md`](./courier-tracking.md).
