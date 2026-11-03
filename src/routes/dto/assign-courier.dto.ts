import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const AssignCourierSchema = z
  .object({
    courierId: z.int().positive(),
  })
  .strict();

export class AssignCourierDto extends createZodDto(AssignCourierSchema) {}
