import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const ListUsersQuerySchema = z
  .object({
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().default(50),
  })
  .strict();

export class ListUsersQueryDto extends createZodDto(ListUsersQuerySchema) {}
