import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

const DraftDeliveryItemSchema = z
  .object({
    title: z.string().trim().min(1),
    price: z.int().nonnegative(),
    quantity: z.int().positive().default(1),
    isPrepared: z.boolean().optional(),
    isReturned: z.boolean().optional(),
  })
  .strict();

const DraftWaypointBaseSchema = z
  .object({
    address: z.string().trim().min(1),
    phone: z.string().trim().min(9).max(12).optional(),
    latitude: z.number(),
    longitude: z.number(),
    entrance: z.string().trim().min(1).optional(),
    floor: z.string().trim().min(1).optional(),
    apartment: z.string().trim().min(1).optional(),
    comment: z.string().trim().min(1).optional(),
    arrivalStart: z.coerce.date().optional(),
    arrivalEnd: z.coerce.date().optional(),
  })
  .strict();

export const CreateDraftPickupWaypointSchema = DraftWaypointBaseSchema;

export class CreateDraftPickupWaypointDto extends createZodDto(
  CreateDraftPickupWaypointSchema,
) {}

export const CreateDraftDeliveryWaypointSchema = DraftWaypointBaseSchema.extend({
  delivery: z
    .object({
      items: z.array(DraftDeliveryItemSchema).min(1),
    })
    .strict(),
}).strict();

export class CreateDraftDeliveryWaypointDto extends createZodDto(
  CreateDraftDeliveryWaypointSchema,
) {}

export const UpdateDraftWaypointSchema = DraftWaypointBaseSchema.partial()
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one field is required',
  });

export class UpdateDraftWaypointDto extends createZodDto(
  UpdateDraftWaypointSchema,
) {}

export const UpdateDraftDeliveryItemsSchema = z
  .object({
    items: z.array(DraftDeliveryItemSchema).min(1),
  })
  .strict();

export class UpdateDraftDeliveryItemsDto extends createZodDto(
  UpdateDraftDeliveryItemsSchema,
) {}
