import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { CourierViehicleType } from '../../generated/prisma/client';

export const UpdateViehicleTypeSchema = z
  .object({
    vehicleType: z.enum([
      CourierViehicleType.CAR,
      CourierViehicleType.BIKE,
      CourierViehicleType.FOOT,
    ]),
  })
  .strict();

export class UpdateViehicleTypeDto extends createZodDto(
  UpdateViehicleTypeSchema,
) {}
