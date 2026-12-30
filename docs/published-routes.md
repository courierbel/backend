# Published routes — работа с созданными маршрутами

Документ про **опубликованные** маршруты (`published: true`): списки админа, назначение курьера.

Создание и правка черновика — в [`draft-routes.md`](./draft-routes.md).  
API клиента (свои списки / детали) — в [`published-routes-customer.md`](./published-routes-customer.md).  
API курьера (списки, claim, прибытие) — в [`published-routes-courier.md`](./published-routes-courier.md).  
Публичный трек получателя — в [`public-delivery-track.md`](./public-delivery-track.md).

Все эндпоинты требуют JWT, **кроме** публичной ссылки:

```http
Authorization: Bearer <access_token>
Content-Type: application/json
```

Базовый путь: `/routes`.  
В списках и действиях ниже участвуют **только published**-маршруты (черновики в `GET /routes/all` не видны).

---

## Жизненный цикл

```
draft → POST .../publish → published route
                              │
              ┌───────────────┼───────────────┐
              ▼               ▼               ▼
         списки/GET     ADMIN назначает   COURIER claim
         customer/admin  курьера          (см. courier-doc)
              │               │
              │               └── публичная ссылка получателя
              │                   (см. public-delivery-track.md)
              │
              └── POST .../unpublish → снова draft
                  (см. draft-routes.md)
```

Поле `courierId` на маршруте:

| Значение | Смысл |
| --- | --- |
| `null` | Свободен, курьер может `claim` |
| число | Назначен; admin может переназначить; другой курьер не может `claim` |

---

## Эндпоинты (обзор)

| Метод | Путь | Роль | Назначение |
| --- | --- | --- | --- |
| `GET` | `/routes/all` | ADMIN | Все published-маршруты |
| `GET` | `/routes/all/:id` | ADMIN | Любой маршрут по id |
| `GET` | `/routes/in-progress/count` | ADMIN | Кол-во маршрутов «в работе» |
| `GET` | `/routes/all/couriers/:courierId/in-progress` | ADMIN | В работе у конкретного курьера |
| `GET` | `/routes/all/customers/:customerId/incomplete` | ADMIN | Незавершённые у конкретного заказчика |
| `GET` | `/routes/all/customers/:customerId/complete` | ADMIN | Завершённые у конкретного заказчика |
| `PATCH` | `/routes/:routeId/waypoints/:waypointId/arrival` | ADMIN | Вручную задать `actualArrivalTime` |
| `PATCH` | `/routes/:id/courier` | ADMIN | Назначить / переназначить курьера |

Клиентские эндпоинты (`GET /routes/incomplete`, `/complete`, `/:id`) — [`published-routes-customer.md`](./published-routes-customer.md).  
Курьерские эндпоинты (`/available`, `/in-progress`, `/completed`, `/courier/:id`, `claim`, `POST .../arrival`) — [`published-routes-courier.md`](./published-routes-courier.md).  
Публичный трек (`/public/:token`, `/public/:token/location`) — [`public-delivery-track.md`](./public-delivery-track.md).

---

## Query-фильтры списков

Общий DTO `SearchRoutesQueryDto` для клиентских списков, `GET /routes/all` и курьерских списков.

| Параметр | Тип | По умолчанию | Описание |
| --- | --- | --- | --- |
| `page` | int ≥ 1 | `1` | Страница |
| `limit` | int ≥ 1 | `1000` | Размер страницы |
| `createdFrom` / `createdTo` | ISO date | — | Диапазон `Route.createdAt` (включительно, день целиком) |
| `deliveryArrivalStartFrom` / `To` | ISO date | — | Есть DELIVERY-waypoint с `arrivalStart` в диапазоне |
| `pickupArrivalStartFrom` / `To` | ISO date | — | Есть PICKUP-waypoint с `arrivalStart` в диапазоне |
| `courierShiftStartFrom` / `To` | ISO datetime | — | Завершённые маршруты в окне (см. ниже); **с точным временем** |
| `searchStr` | string | — | Подстрока (без учёта регистра) по адресам, телефонам, именам, составу посылки; `Delivery.id` при `#<id>` |

Если указаны оба конца диапазона, `from` не может быть позже `to` → **400**.  
Лишние query-ключи отклоняются (`.strict()`).

### `searchStr`

Совпадение, если подстрока найдена хотя бы в одном из полей:

| Область | Поля |
| --- | --- |
| Waypoints | `address`, `phone` |
| Посылка | `DeliveryItem.title` |
| Доставка | `Delivery.id` — если `searchStr` вида `#123` (после `#` положительное целое) |
| Заказчик | `Customer.title`, `User.phone` |
| Курьер | `Courier.title`, `User.phone` |

Пример:

```http
GET /routes/all?searchStr=иванов
Authorization: Bearer <admin_token>
```

### `courierShiftStartFrom` / `courierShiftStartTo`

Единственный фильтр, который учитывает **время** (не обрезается до суток).  
Отбирает маршруты, завершённые в окне (момент последнего `actualArrivalTime`):

1. Все waypoints посещены (`actualArrivalTime != null`).
2. Хотя бы один `actualArrivalTime` ∈ `[from, to]` (открытые границы допустимы).
3. Ни один `actualArrivalTime` не позже `courierShiftStartTo` (если `to` задан).

Пример (курьер):

```http
GET /routes/completed?courierShiftStartFrom=2026-10-05T08:00:00.000Z&courierShiftStartTo=2026-10-05T20:00:00.000Z
Authorization: Bearer <courier_token>
```

Пример (админ):

```http
GET /routes/all?page=1&limit=20&createdFrom=2026-09-01&createdTo=2026-09-30
Authorization: Bearer <admin_token>
```

Сортировка: `createdAt desc`.

---

## Списки и просмотр (ADMIN)

### Все маршруты

```http
GET /routes/all
GET /routes/all/:id
```

- Все published-маршруты (с пагинацией/фильтрами).
- `GET /routes/all/:id` — любой id (в т.ч. теоретически неопубликованный, если знать id; списки всё равно фильтруют `published`).

### Счётчик «в работе»

```http
GET /routes/in-progress/count
```

Published-маршруты с назначенным курьером и ≥1 waypoint без `actualArrivalTime`.

**200**

```json
{ "count": 12 }
```

### В работе у курьера

```http
GET /routes/all/couriers/:courierId/in-progress
```

`:courierId` — id модели **Courier** (не User).  
Published-маршруты этого курьера с ≥1 waypoint без `actualArrivalTime`.  
Те же query-фильтры, что у списков (`page`, `limit`, даты…).

**200** — `RouteResponse[]`

| HTTP | Когда |
| --- | --- |
| 404 | Курьер не найден |

### Незавершённые / завершённые у заказчика

```http
GET /routes/all/customers/:customerId/incomplete
GET /routes/all/customers/:customerId/complete
```

`:customerId` — id модели **Customer** (не User).  
Те же query-фильтры, что у списков.

| Путь | Критерий |
| --- | --- |
| `incomplete` | ≥1 waypoint без `actualArrivalTime` (в т.ч. ещё без курьера) |
| `complete` | есть waypoints, у **всех** заполнен `actualArrivalTime` |

**200** — `RouteResponse[]`

| HTTP | Когда |
| --- | --- |
| 404 | Заказчик не найден |

---

## Отметить прибытие (ADMIN)

Курьер отмечает прибытие через `POST` (время = now) — [`published-routes-courier.md`](./published-routes-courier.md#отметить-прибытие-на-waypoint).

Админ задаёт время вручную:

```http
PATCH /routes/:routeId/waypoints/:waypointId/arrival
```

**Body** (обязательно)

```json
{
  "actualArrivalTime": "2026-09-29T12:30:00.000Z"
}
```

Условия: published, waypoint на маршруте (назначение курьера не требуется).

**200** — полный `RouteResponse`.

| HTTP | Когда |
| --- | --- |
| 400 | Маршрут не опубликован / нет `actualArrivalTime` |
| 404 | Маршрут или waypoint не найден |

После заполнения `actualArrivalTime` у всех waypoints маршрут попадает в курьерский `GET /routes/completed`.

---

## Назначение курьера (ADMIN)

```http
PATCH /routes/:id/courier
```

**Body**

```json
{
  "courierId": 5
}
```

`courierId` — положительный int, id из модели `Courier` (не `userId`).

Поведение:

1. Маршрут должен существовать и быть **published**.
2. Курьер с таким id должен существовать.
3. `courierId` на маршруте **перезаписывается** (можно сменить курьера).

**200** — полный `RouteResponse` (включая `courier`).

| HTTP | Когда |
| --- | --- |
| 400 | Маршрут не опубликован |
| 404 | Маршрут не найден / курьер не найден |
| 403 | Нет роли ADMIN |

Список / детали курьеров для UI: `GET /users/couriers`, `GET /users/couriers/:userId` (ADMIN) — [`users.md`](./users.md).

Самозахват курьером (`POST /routes/:id/claim`) — [`published-routes-courier.md`](./published-routes-courier.md#самозахват-claim).

---

## Ответ `RouteResponse` (кратко)

Тот же shape, что после `publish` / `GET draft`:

```ts
type RouteResponse = {
  id: number;
  paymentAmount: number; // копейки
  paymentComponents: RoutePaymentComponents | null;
  courierRewardAmount: number | null; // копейки; выплата или расчёт
  rewardTransactionId: number | null;
  estimatedTime: number; // секунды
  published: boolean;
  customerId: number;
  courierId: number | null;
  createdAt: string;
  updatedAt: string;
  waypoints: Array<{
    id: number;
    waypointType: 'PICKUP' | 'DELIVERY' | 'RETURN' | null;
    address: string;
    latitude: number;
    longitude: number;
    // … phone, entrance, arrivals, comment
    deliveries: Array<{
      delivery: {
        id: number;
        items: Array<{
          id: number;
          title: string;
          price: number;
          quantity: number;
          // …
        }>;
      };
    }>;
    waypointToZones: Array<{
      distance: number;
      path: unknown;
      zone: { id: number; name: string | null }; // "A" | "Outside"
    }>;
  }>;
  customer: unknown; // + legalData
  courier: unknown | null;
};
```

`paymentComponents` — `distance` (весь маршрут) + `windows[deliveryId]`. Подробнее в draft-доке.

---

## Типичные сценарии на фронте

### Админ: раздать заказ курьеру

```ts
const couriers = await api.get('/users/couriers');
const route = await api.patch(`/routes/${routeId}/courier`, {
  courierId: selectedCourier.id,
});
// route.courierId === selectedCourier.id
```

Клиентские сценарии — [`published-routes-customer.md`](./published-routes-customer.md#типичный-сценарий-на-фронте).  
Курьерские сценарии (claim, прибытие) — [`published-routes-courier.md`](./published-routes-courier.md#типичный-сценарий-на-фронте).

---

## Связь с draft

| Действие | API |
| --- | --- |
| Создать / править до публикации | `/routes/draft/...` |
| Опубликовать | `POST /routes/draft/:id/publish` |
| Вернуть в черновик | `POST /routes/draft/:id/unpublish` |
| Смотреть / назначать курьера (admin) | этот документ (`/routes/...`) |
| Списки / детали (customer) | [`published-routes-customer.md`](./published-routes-customer.md) |
| Списки / claim / прибытие (courier) | [`published-routes-courier.md`](./published-routes-courier.md) |

После `unpublish` маршрут пропадает из клиентских/админских списков published; `claim` / `assign` на него вернут **400** (нужен published). Unpublish доступен клиенту и админу только пока курьер не назначен.

Админ может править уже принятую или идущую доставку без unpublish: draft-мутации идут по published-маршруту, курьер продолжает видеть заказ. Сохранение вызывает `POST /routes/draft/:id/publish` и пересчитывает заморозку с кошелька заказчика. Завершённую доставку править нельзя.
