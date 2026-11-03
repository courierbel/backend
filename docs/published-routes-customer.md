# Published routes — API для клиента (CUSTOMER)

Просмотр **опубликованных** маршрутов заказчиком: незавершённые / завершённые списки и детали одного.

Админ (списки / назначение курьера) — [`published-routes.md`](./published-routes.md).  
Курьер (claim, прибытие) — [`published-routes-courier.md`](./published-routes-courier.md).  
Черновик / publish / unpublish — [`draft-routes.md`](./draft-routes.md).  
Публичная ссылка получателя — [`public-delivery-track.md`](./public-delivery-track.md).

Все запросы требуют JWT (роль **CUSTOMER**):

```http
Authorization: Bearer <access_token>
Content-Type: application/json
```

Базовый путь: `/routes`. Участвуют только `published: true` (черновики здесь не видны).

---

## Эндпоинты (обзор)

| Метод | Путь | Назначение |
| --- | --- | --- |
| `GET` | `/routes/incomplete` | Свои незавершённые published-маршруты |
| `GET` | `/routes/complete` | Свои завершённые published-маршруты |
| `GET` | `/routes/:id` | Один свой маршрут |

Query-фильтры списков (`page`, `limit`, даты…) — общие с админскими/курьерскими: см. [`published-routes.md`](./published-routes.md#query-фильтры-списков).

---

## Списки

```http
GET /routes/incomplete
GET /routes/complete
```

- Только маршруты текущего `customerId` (из JWT → `user.customer.id`).
- Только `published: true`.
- Сортировка: `createdAt desc`.
- Пагинация и фильтры через `SearchRoutesQueryDto`.

| Путь | Критерий |
| --- | --- |
| `incomplete` | ≥1 waypoint без `actualArrivalTime` |
| `complete` | есть waypoints, у **всех** заполнен `actualArrivalTime` |

Пример:

```http
GET /routes/incomplete?page=1&limit=20&createdFrom=2026-09-01&createdTo=2026-09-30
Authorization: Bearer <customer_token>
```

**200** — массив `RouteResponse[]` (shape — в [`published-routes.md`](./published-routes.md#ответ-routeresponse-кратко)).

---

## Детали маршрута

```http
GET /routes/:id
```

Полный `RouteResponse` для **своего** published-маршрута.

Чужой / несуществующий → Prisma `NotFound` (обычно **404**).

---

## Типичный сценарий на фронте

```ts
// Активные заказы
const incomplete = await api.get('/routes/incomplete', {
  params: { page: 1, limit: 20 },
});

// История
const complete = await api.get('/routes/complete', {
  params: { page: 1, limit: 20, createdFrom, createdTo },
});

// Детали одного заказа
const route = await api.get(`/routes/${routeId}`);
```

Создание и публикация — [`draft-routes.md`](./draft-routes.md).
