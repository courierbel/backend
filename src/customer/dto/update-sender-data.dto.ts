import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const UpdateSenderDataSchema = z
  .object({
    displayName: z.string().trim().min(1).nullable().optional(),
    isDefault: z.boolean().optional(),
    address: z.string().trim().min(1).nullable().optional(),
    latitude: z.number().nullable().optional(),
    longitude: z.number().nullable().optional(),
    phone: z.string().trim().min(9).nullable().optional(),
    entrance: z.string().trim().min(1).nullable().optional(),
    floor: z.string().trim().min(1).nullable().optional(),
    flat: z.string().trim().min(1).nullable().optional(),
  })
  .strict();

export class UpdateSenderDataDto extends createZodDto(UpdateSenderDataSchema) {}
