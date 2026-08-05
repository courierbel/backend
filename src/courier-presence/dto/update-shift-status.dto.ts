import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { CourierShiftStatus } from '../../generated/prisma/client';

export const UpdateShiftStatusSchema = z
  .object({
    shiftStatus: z.enum([
      CourierShiftStatus.OFFLINE,
      CourierShiftStatus.ONLINE,
      CourierShiftStatus.BREAK,
    ]),
  })
  .strict();

export class UpdateShiftStatusDto extends createZodDto(
  UpdateShiftStatusSchema,
) {}
