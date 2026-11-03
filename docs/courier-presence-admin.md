# Courier presence — API для админа

Управление presence курьеров и список «кто на смене».  
Базовый путь: `/courier-presence`. Роль: **ADMIN**.

Эндпоинты курьера — в [`courier-presence-courier.md`](./courier-presence-courier.md).  
Live-геолокация (отдельно) — [`courier-tracking.md`](./courier-tracking.md).

Все запросы:

```http
Authorization: Bearer <access_token>
Content-Type: application/json
```

---

## Обзор

| Метод | Путь | Назначение |
| --- | --- | --- |
| `GET` | `/courier-presence` | Список presence со статусом ONLINE / BREAK |
| `GET` | `/courier-presence/:courierId/shifts` | История смен курьера |
| `PATCH` | `/courier-presence/:courierId/status` | Выставить `shiftStatus` курьеру |
| `PATCH` | `/courier-presence/:courierId/vehicle-type` | Выставить `vehicleType` курьеру |

`:courierId` — id записи **Courier** (не User).

---

## Типы

```ts
type CourierShiftStatus = 'OFFLINE' | 'ONLINE' | 'BREAK';
type CourierViehicleType = 'CAR' | 'BIKE' | 'FOOT';

type CourierPresenceView = {
  id: number;
  courierId: number;
  shiftStatus: CourierShiftStatus;
  vehicleType: CourierViehicleType;
  lastSeenAt: string | null; // ISO-8601
  /** true, если lastSeenAt был в пределах последних 90 с */
  isOnline: boolean;
};
```

`isOnline` — вычисляемое поле: heartbeat не старше **90 секунд** (`COURIER_ONLINE_TTL_MS`).  
`shiftStatus` и `isOnline` независимы: курьер может быть `ONLINE` по смене, но `isOnline: false`, если приложение не шлёт heartbeat.

---

## `GET /courier-presence`

Список presence, у которых `shiftStatus` ∈ `{ ONLINE, BREAK }`.  
Курьеры с `OFFLINE` **не** попадают в ответ.

```http
GET /courier-presence
Authorization: Bearer <admin_token>
```

**200** — `CourierPresenceView[]`

```json
[
  {
    "id": 1,
    "courierId": 3,
    "shiftStatus": "ONLINE",
    "vehicleType": "BIKE",
    "lastSeenAt": "2026-10-02T11:20:00.000Z",
    "isOnline": true
  },
  {
    "id": 2,
    "courierId": 7,
    "shiftStatus": "BREAK",
    "vehicleType": "CAR",
    "lastSeenAt": "2026-10-02T11:05:00.000Z",
    "isOnline": false
  }
]
```

Для диспетчерской карты: фильтруйте клиентски по `isOnline`, если нужны только «живые» курьеры.

---

## `GET /courier-presence/:courierId/shifts`

История смен курьера (`courier_shifts`), сортировка по `startAt` **desc**.

```http
GET /courier-presence/3/shifts
Authorization: Bearer <admin_token>
```

**200** — `CourierShiftView[]`

```ts
type CourierShiftView = {
  id: number;
  courierId: number;
  startAt: string; // ISO-8601
  endAt: string | null; // null — смена открыта
};
```

| HTTP | Когда |
| --- | --- |
| 404 | Курьер не найден |

---

## `PATCH /courier-presence/:courierId/status`

Принудительно сменить статус смены курьера.

**Body**

```json
{
  "shiftStatus": "OFFLINE"
}
```

| Поле | Значения |
| --- | --- |
| `shiftStatus` | `OFFLINE` \| `ONLINE` \| `BREAK` |

**200** — `CourierPresenceView`

| HTTP | Когда |
| --- | --- |
| 400 | Валидация body / невалидный `courierId` |
| 404 | Курьер или его presence не найден |

Пример:

```http
PATCH /courier-presence/3/status
Authorization: Bearer <admin_token>
Content-Type: application/json

{ "shiftStatus": "OFFLINE" }
```

---

## `PATCH /courier-presence/:courierId/vehicle-type`

Принудительно сменить тип транспорта.

**Body**

```json
{
  "vehicleType": "CAR"
}
```

| Поле | Значения |
| --- | --- |
| `vehicleType` | `CAR` \| `BIKE` \| `FOOT` |

**200** — `CourierPresenceView`

| HTTP | Когда |
| --- | --- |
| 400 | Валидация body / невалидный `courierId` |
| 404 | Курьер или его presence не найден |

---

## Ошибки (общие)

| Ситуация | HTTP | Сообщение |
| --- | --- | --- |
| Курьер / presence не найден | 404 | `Курьер или его presence не найден` |
| Невалидный body | 400 | Zod validation |

Админские методы **не** требуют профиля курьера у текущего пользователя.

---

## Связь со статусом и heartbeat

| Поле | Кто пишет | Смысл |
| --- | --- | --- |
| `shiftStatus` | курьер (`me/status`) или админ (`:id/status`) | На смене / перерыв / выключен |
| `lastSeenAt` | курьер (`me/heartbeat`) | Последний ping приложения |
| `isOnline` | сервер (вычисление) | Ping свежее 90 с |

Список `GET /courier-presence` смотрит только на `shiftStatus` (ONLINE/BREAK), не на `isOnline`.

При смене `shiftStatus` пишется история в `courier_shifts` (открытие при выходе из `OFFLINE`, закрытие при уходе в `OFFLINE`). Подробнее — [`courier-presence-courier.md`](./courier-presence-courier.md#типичный-сценарий-смены).

Код: `src/courier-presence/courier-presence.controller.ts`.
