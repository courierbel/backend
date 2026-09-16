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
    phone: z.string().trim().min(9).max(12),
    latitude: z.number(),
    longitude: z.number(),
    entrance: z.string().trim().min(1),
    floor: z.string().trim().min(1).optional(),
    apartment: z.string().trim().min(1).optional(),
    waypointType: z.enum([
      WaypointType.DELIVERY,
      WaypointType.PICKUP,
      WaypointType.RETURN,
    ]),
    comment: z.string().trim().min(1).optional(),
    deliveryIndexes: z.array(z.int().nonnegative()).min(1),
    arrivalStart: z.coerce.date().optional(),
    arrivalEnd: z.coerce.date().optional(),
  })
  .strict();

export const CreateRouteSchema = z
  .object({
    distance: z.int().nonnegative().optional(),
    deliveries: z.array(CreateDeliverySchema).min(1),
    waypoints: z.array(CreateWaypointSchema).min(1),
  })
  .strict()
  .superRefine((value, ctx) => {
    const deliveryCount = value.deliveries.length;

    for (const [wIdx, waypoint] of value.waypoints.entries()) {
      const seen = new Set<number>();
      for (const [iIdx, idx] of waypoint.deliveryIndexes.entries()) {
        if (idx >= deliveryCount) {
          ctx.addIssue({
            code: 'custom',
            path: ['waypoints', wIdx, 'deliveryIndexes', iIdx],
            message: `Delivery index ${idx} is out of range`,
          });
        }
        if (seen.has(idx)) {
          ctx.addIssue({
            code: 'custom',
            path: ['waypoints', wIdx, 'deliveryIndexes', iIdx],
            message: `Duplicate delivery index ${idx}`,
          });
        }
        seen.add(idx);
      }
    }

    const pickups = value.waypoints
      .map((waypoint, index) => ({ waypoint, index }))
      .filter(({ waypoint }) => waypoint.waypointType === WaypointType.PICKUP);

    if (pickups.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['waypoints'],
        message: 'Route must contain at least one PICKUP waypoint',
      });
      return;
    }

    for (const { waypoint, index: wIdx } of pickups) {
      const set = new Set(waypoint.deliveryIndexes);
      for (let i = 0; i < deliveryCount; i++) {
        if (!set.has(i)) {
          ctx.addIssue({
            code: 'custom',
            path: ['waypoints', wIdx, 'deliveryIndexes'],
            message: `PICKUP waypoint must include all deliveries (missing index ${i})`,
          });
        }
      }
    }
  });

export class CreateRouteDto extends createZodDto(CreateRouteSchema) {}
