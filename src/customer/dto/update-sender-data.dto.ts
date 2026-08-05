import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const UpdateSenderDataSchema = z
  .object({
    address: z.string().trim().min(1).optional(),
    latitude: z.number().optional(),
    longitude: z.number().optional(),
    phone: z.string().trim().min(9).optional(),
    entrance: z.string().trim().min(1).optional(),
    floor: z.string().trim().min(1).optional(),
    flat: z.string().trim().min(1).optional(),
  })
  .strict();

export class UpdateSenderDataDto extends createZodDto(UpdateSenderDataSchema) {}
