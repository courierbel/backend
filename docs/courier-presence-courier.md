# Courier presence — API для курьера

Смена, тип транспорта и heartbeat «я жив».  
Базовый путь: `/courier-presence`. Роль: **COURIER**.

Админские эндпоинты — в [`courier-presence-admin.md`](./courier-presence-admin.md).  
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
| `PATCH` | `/courier-presence/me/status` | Свой `shiftStatus` |
| `PATCH` | `/courier-presence/me/vehicle-type` | Свой `vehicleType` |
| `POST` | `/courier-presence/me/heartbeat` | Обновить `lastSeenAt` (онлайн) |
| `GET` | `/courier-presence/me/shifts` | История своих смен |

Курьер всегда меняет **свой** presence (из JWT → `user.courier.id`).  
Нет профиля курьера → **403**.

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

type CourierShiftView = {
  id: number;
  courierId: number;
  startAt: string; // ISO-8601
  /** null — смена ещё открыта */
  endAt: string | null;
};
```

`isOnline` считается на сервере: `Date.now() - lastSeenAt ≤ 90_000` мс (`COURIER_ONLINE_TTL_MS`).  
Heartbeat нужно слать чаще, чем раз в 90 секунд, иначе диспетчер увидит `isOnline: false`.

---

## `PATCH /courier-presence/me/status`

Сменить статус смены.

**Body**

```json
{
  "shiftStatus": "ONLINE"
}
```

| Поле | Значения |
| --- | --- |
| `shiftStatus` | `OFFLINE` \| `ONLINE` \| `BREAK` |

Лишние ключи отклоняются (`.strict()`).

**200** — `CourierPresenceView`

```json
{
  "id": 1,
  "courierId": 3,
  "shiftStatus": "ONLINE",
  "vehicleType": "FOOT",
  "lastSeenAt": "2026-10-02T11:00:00.000Z",
  "isOnline": true
}
```

| HTTP | Когда |
| --- | --- |
| 400 | Валидация body |
| 403 | Нет профиля курьера |
| 404 | Presence-запись не найдена |

---

## `PATCH /courier-presence/me/vehicle-type`

Сменить тип транспорта.

**Body**

```json
{
  "vehicleType": "BIKE"
}
```

| Поле | Значения |
| --- | --- |
| `vehicleType` | `CAR` \| `BIKE` \| `FOOT` |

**200** — `CourierPresenceView`

| HTTP | Когда |
| --- | --- |
| 400 | Валидация body |
| 403 | Нет профиля курьера |
| 404 | Presence-запись не найдена |

---

## `POST /courier-presence/me/heartbeat`

Обновляет только `lastSeenAt` = now. Статус смены не меняет.  
Ответ: **200** (не 201).

Body не нужен.

```http
POST /courier-presence/me/heartbeat
Authorization: Bearer <courier_token>
```

**200**

```json
{
  "message": "Heartbeat sent"
}
```

| HTTP | Когда |
| --- | --- |
| 403 | Нет профиля курьера |
| 404 | Presence-запись не найдена |

Рекомендация для приложения: интервал heartbeat ~30–60 с, пока курьер на смене (`ONLINE` / `BREAK`).

---

## `GET /courier-presence/me/shifts`

История смен текущего курьера из `courier_shifts`, сортировка по `startAt` **desc** (последняя сверху).

```http
GET /courier-presence/me/shifts
Authorization: Bearer <courier_token>
```

**200** — `CourierShiftView[]`

```json
[
  {
    "id": 12,
    "courierId": 3,
    "startAt": "2026-10-05T08:00:00.000Z",
    "endAt": null
  },
  {
    "id": 11,
    "courierId": 3,
    "startAt": "2026-10-04T09:15:00.000Z",
    "endAt": "2026-10-04T18:40:00.000Z"
  }
]
```

| HTTP | Когда |
| --- | --- |
| 403 | Нет профиля курьера |
| 404 | Курьер не найден |

`endAt: null` — смена ещё открыта (курьер `ONLINE` / `BREAK`).  
Удобно брать `items[0]` как текущую/последнюю смену для фильтра `courierShiftStartFrom` / `To` на `GET /routes/completed`.

---

## Типичный сценарий смены

```
1. PATCH me/status        { "shiftStatus": "ONLINE" }
2. PATCH me/vehicle-type  { "vehicleType": "BIKE" }   // при необходимости
3. POST  me/heartbeat     — по таймеру, пока на смене
4. PATCH me/status        { "shiftStatus": "BREAK" }  // перерыв
5. PATCH me/status        { "shiftStatus": "OFFLINE" } // конец смены
```

При смене `shiftStatus` сервер ведёт историю в таблице `courier_shifts`:

| Переход | Эффект |
| --- | --- |
| `OFFLINE` → `ONLINE` / `BREAK` | Создаётся смена: `startAt = now`, `endAt = null` |
| `ONLINE` ↔ `BREAK` | Открытая смена не меняется |
| `ONLINE` / `BREAK` → `OFFLINE` | Открытая смена закрывается: `endAt = now` |
| → `BREAK` / `OFFLINE` | Live-позиция курьера удаляется из `courier-tracking` store |

Код: `src/courier-presence/courier-presence.controller.ts`.
