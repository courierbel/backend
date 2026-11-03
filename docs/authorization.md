# Authorization

## Overview

Authentication is phone + password based. Passwords are stored as bcrypt hashes. Successful login issues a JWT access token. Refresh tokens are not issued yet (config keys `REFRESH_TOKEN_*` exist for future use).

## Modules

| Module | Responsibility |
| --- | --- |
| `UsersModule` | Persistence: create user, lookup by phone/id. Never hashes passwords or issues tokens. |
| `AuthModule` | Register/login flows, bcrypt hashing, JWT signing. Depends on `UsersModule` and `@nestjs/jwt`. |

## Endpoints

### `POST /auth/register`

Body (Zod / `RegisterDto`):

```json
{
  "phone": "+375291234567",
  "password": "secret1",
  "confirmPassword": "secret1"
}
```

- Validates body via `nestjs-zod` (`ZodValidationPipe`).
- Hashes password with bcrypt (10 rounds).
- Creates a row in `users`.
- Success: `201` with `{ "message": "Пользователь создан" }`.
- Duplicate phone: service throws `UserAlreadyExistsError` → controller maps to `409 Conflict`.

### `POST /auth/login`

Body (Zod / `LoginDto`):

```json
{
  "phone": "+375291234567",
  "password": "secret1"
}
```

- Loads user by phone, compares password with `bcrypt.compare`.
- On success signs a JWT and returns:

```json
{
  "user": {
    "id": 1,
    "phone": "+375291234567",
    "createdAt": "...",
    "updatedAt": "..."
  },
  "tokens": {
    "access": "<jwt>"
  }
}
```

- Invalid phone/password: `InvalidCredentialsError` → `401 Unauthorized`. Password is never returned.

## JWT access token

| Setting | Source |
| --- | --- |
| Secret | `JWT_SECRET` |
| Lifetime | `JWT_EXPIRES_IN` (e.g. `30d`) |

Payload:

```ts
{
  sub: number; // user id
  phone: string;
}
```

Clients should send the access token as:

```http
Authorization: Bearer <access>
```

## Protecting routes

`JwtAuthGuard` is registered globally as `APP_GUARD`. Every route requires a valid Bearer access token unless marked `@Public()`.

The guard delegates to `AuthPipeline`, which runs ordered steps:

1. `CheckPublicStep` — `@Public()` routes short-circuit with allow
2. `ExtractTokenStep` — reads `Authorization: Bearer <token>`
3. `VerifyJwtStep` — verifies JWT with `JWT_SECRET`
4. `LoadUserStep` — loads user by `payload.sub`, sets `request.user`
5. `CheckRolesStep` — enforces `@Roles(...)` if present

Missing/invalid/expired token or deleted user → `401 Unauthorized`.  
Missing required role → `403 Forbidden`.

Public endpoints (no token required):

- `POST /auth/register`
- `POST /auth/login`
- `GET /healthz`

```ts
import { Public } from '../auth/decorators/public.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { PublicUser } from '../users/users.service';

// Open route
@Public()
@Post('login')
login() { ... }

// Protected by default — no extra decorator
@Get('me')
getMe(@CurrentUser() user: PublicUser) {
  return user;
}
```

Feature modules do **not** need to import `AuthModule` just to protect controllers.

## Error handling convention

- **Services** throw domain errors (`DomainError` subclasses), never Nest HTTP exceptions.
- **Controllers** catch known domain errors and map them to HTTP exceptions.
- Validation failures are raised by `ZodValidationPipe` as HTTP `400` before the handler runs.

Domain errors used by auth/users:

- `UserAlreadyExistsError` — register, unique phone
- `InvalidCredentialsError` — login failure
- `UserNotFoundError` — user lookup by id (`GET /users/couriers|:customers/:userId`, …)

API пользователей (списки / детали / типы): [`users.md`](./users.md).

## Password rules

- Minimum length: 6 (enforced in Zod schemas).
- Register requires `password === confirmPassword`.
- Stored only as bcrypt hash in `users.password`.
