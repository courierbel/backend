import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const LoginSchema = z
  .object({
    phone: z
      .string({ error: 'Номер телефона не может быть пустым' })
      .min(9, { message: 'Номер телефона должен быть не менее 9 цифр' }),
    password: z
      .string({ error: 'Пароль не может быть пустым' })
      .min(6, { message: 'Пароль должен быть не менее 6 символов' }),
  })
  .strict();

export class LoginDto extends createZodDto(LoginSchema) {}
