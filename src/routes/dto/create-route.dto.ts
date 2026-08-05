import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { WaypointType } from '../../generated/prisma/client';

const CreateDeliveryItemSchema = z
  .object({
    title: z.string().trim().min(1),
    price: z.int().nonnegative(),
    quantity: z.int().positive().default(1),
    isPrepared: z.boolean().optional(),
    isReturned: z.boolean().optional(),
  })
  .strict();

const CreateDeliverySchema = z
  .object({
    items: z.array(CreateDeliveryItemSchema).min(1),
  })
  .strict();

const CreateWaypointSchema = z
  .object({
    address: z.string().trim().min(1),
    latitude: z.number(),
    longitude: z.number(),
    entrance: z.string().trim().min(1),
    floor: z.string().trim().min(1).optional(),
    apartment: z.string().trim().min(1).optional(),
    waypointType: z
      .enum([WaypointType.DELIVERY, WaypointType.PICKUP, WaypointType.RETURN])
      .optional(),
    arrivalStart: z.coerce.date().optional(),
    arrivalEnd: z.coerce.date().optional(),
    comment: z.string().trim().min(1).optional(),
    deliveries: z.array(CreateDeliverySchema).default([]),
  })
  .strict();

export const CreateRouteSchema = z
  .object({
    waypoints: z.array(CreateWaypointSchema).min(1),
  })
  .strict();

export class CreateRouteDto extends createZodDto(CreateRouteSchema) {}
