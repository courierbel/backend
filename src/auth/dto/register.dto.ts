import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { Role } from '../../generated/prisma/client';

export const RegisterSchema = z
  .object({
    role: z
      .enum([Role.CUSTOMER, Role.COURIER], { error: 'Неверная роль' }),
    title: z
      .string({ error: 'Имя не может быть пустым' })
      .min(1, { message: 'Имя должно быть не менее 1 символа' }),
    phone: z
      .string({ error: 'Номер телефона не может быть пустым' })
      .min(9, { message: 'Номер телефона должен быть не менее 9 цифр' }),
    password: z
      .string({ error: 'Пароль не может быть пустым' })
      .min(6, { message: 'Пароль должен быть не менее 6 символов' }),
    confirmPassword: z
      .string({ error: 'Пароль не может быть пустым' })
      .min(6, { message: 'Пароль должен быть не менее 6 символов' }),
  })
  .strict()
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Пароли не совпадают',
    path: ['confirmPassword'],
  });

export class RegisterDto extends createZodDto(RegisterSchema) {}
