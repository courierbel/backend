import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { CourierCompensationType } from '../../generated/prisma/client';

export const UpdateCourierCompensationTypeSchema = z
  .object({
    compensationType: z.enum([
      CourierCompensationType.PERCENT,
      CourierCompensationType.SALARY,
    ]),
  })
  .strict();

export class UpdateCourierCompensationTypeDto extends createZodDto(
  UpdateCourierCompensationTypeSchema,
) {}
