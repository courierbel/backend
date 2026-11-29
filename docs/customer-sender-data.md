# Customer — сохранённые адреса отправителя

CRUD массива `CustomerSenderData` для роли **CUSTOMER**: несколько адресов, опциональный дефолт, `displayName`.

Юридические данные (`legal-data`) — в модуле `customer`, не в этом документе.  

Все запросы требуют JWT (роль **CUSTOMER**):

```http
Authorization: Bearer <access_token>
Content-Type: application/json
```

Базовый путь: `/customer/me/sender-data`.

---

## Эндпоинты (обзор)

| Метод | Путь | Назначение |
| --- | --- | --- |
| `GET` | `/customer/me/sender-data` | Список всех сохранённых адресов |
| `POST` | `/customer/me/sender-data` | Создать адрес |
| `PATCH` | `/customer/me/sender-data/:id` | Обновить адрес (в т.ч. сделать дефолтным) |
| `DELETE` | `/customer/me/sender-data/:id` | Удалить адрес |

`:id` — id записи `CustomerSenderData`, принадлежащей текущему customer.

---

## Модель ответа

```ts
type CustomerSenderData = {
  id: number;
  displayName: string | null;
  isDefault: boolean;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  phone: string | null;
  entrance: string | null;
  floor: string | null;
  flat: string | null;
  customerId: number;
};
```

---

## Правила дефолта

- У customer **не больше одного** адреса с `isDefault: true` (partial unique index в БД).
- Первый созданный адрес **не** становится дефолтным сам — только если в body передан `isDefault: true`.
- При create/update с `isDefault: true` у остальных адресов этого customer `isDefault` сбрасывается в `false`.
- При `isDefault: false` или удалении дефолтного адреса дефолта может не быть: `customer.senderData` в `/users/me` станет `null`, пока клиент явно не назначит другой.
- Удаление **не** назначает другой адрес дефолтным.

---

## `GET /customer/me/sender-data`

```http
GET /customer/me/sender-data
Authorization: Bearer <customer_token>
```

Сортировка: сначала `isDefault desc`, затем `id asc`.

**200** — `CustomerSenderData[]`

| HTTP | Когда |
| --- | --- |
| 403 | Нет профиля customer у user |

---

## `POST /customer/me/sender-data`

```http
POST /customer/me/sender-data
Authorization: Bearer <customer_token>
Content-Type: application/json
```

**Body** (все поля опциональны, лишние ключи → **400**)

```json
{
  "displayName": "Офис",
  "isDefault": true,
  "address": "ул. Ленина 1",
  "latitude": 53.9,
  "longitude": 27.56,
  "phone": "291112233",
  "entrance": "1",
  "floor": "2",
  "flat": "10"
}
```

**201/200** — созданная `CustomerSenderData`.

| HTTP | Когда |
| --- | --- |
| 403 | Нет профиля customer |

---

## `PATCH /customer/me/sender-data/:id`

```http
PATCH /customer/me/sender-data/3
Authorization: Bearer <customer_token>
Content-Type: application/json
```

**Body** — частичное обновление; строковые поля можно сбросить в `null`.

```json
{
  "displayName": "Склад",
  "isDefault": true
}
```

**200** — обновлённая `CustomerSenderData`.

| HTTP | Когда |
| --- | --- |
| 403 | Нет профиля customer |
| 404 | Адрес не найден или чужой |

---

## `DELETE /customer/me/sender-data/:id`

```http
DELETE /customer/me/sender-data/3
Authorization: Bearer <customer_token>
```

**204** — без тела.

| HTTP | Когда |
| --- | --- |
| 403 | Нет профиля customer |
| 404 | Адрес не найден или чужой |

---

## Типичный сценарий на фронте

```ts
// Список сохранённых
const addresses = await api.get('/customer/me/sender-data');

// Добавить и сразу сделать дефолтным
await api.post('/customer/me/sender-data', {
  displayName: 'Офис',
  address: 'ул. Ленина 1',
  isDefault: true,
});

// Сменить дефолт
await api.patch(`/customer/me/sender-data/${otherId}`, { isDefault: true });

// В профиле — только дефолт
const me = await api.get('/users/me');
// me.customer.senderData?.isDefault === true || me.customer.senderData === null
```

Код: `src/customer/sender-data.service.ts`, `src/customer/customer.controller.ts`.
