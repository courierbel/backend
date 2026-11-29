import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const CreateSenderDataSchema = z
  .object({
    displayName: z.string().trim().min(1).optional(),
    isDefault: z.boolean().optional(),
    address: z.string().trim().min(1).optional(),
    latitude: z.number().optional(),
    longitude: z.number().optional(),
    phone: z.string().trim().min(9).optional(),
    entrance: z.string().trim().min(1).optional(),
    floor: z.string().trim().min(1).optional(),
    flat: z.string().trim().min(1).optional(),
  })
  .strict();

export class CreateSenderDataDto extends createZodDto(CreateSenderDataSchema) {}
