import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

function addDateRangeIssue(
  value: { from?: Date; to?: Date },
  ctx: z.RefinementCtx,
  pathPrefix: string,
  label: string,
) {
  if (value.from !== undefined && value.to !== undefined && value.from > value.to) {
    ctx.addIssue({
      code: 'custom',
      path: [`${pathPrefix}To`],
      message: `${label}: date "to" must be greater than or equal to "from"`,
    });
  }
}

export const ListCompleteRoutesQuerySchema = z
  .object({
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(100).default(20),

    /**
     * Подстрока (case-insensitive) по адресам, телефонам,
     * именам заказчика/курьера и названиям позиций посылки;
     * точное совпадение Delivery.id при `#<id>`.
     */
    searchStr: z.string().trim().min(1).optional(),

    /** Фильтр по Route.createdAt (начало диапазона, включительно). */
    createdFrom: z.coerce.date().optional(),
    /** Фильтр по Route.createdAt (конец диапазона, включительно). */
    createdTo: z.coerce.date().optional(),

    /** Фильтр по Waypoint.arrivalStart с типом DELIVERY (начало диапазона). */
    deliveryArrivalStartFrom: z.coerce.date().optional(),
    /** Фильтр по Waypoint.arrivalStart с типом DELIVERY (конец диапазона). */
    deliveryArrivalStartTo: z.coerce.date().optional(),

    /** Фильтр по Waypoint.arrivalStart с типом PICKUP (начало диапазона). */
    pickupArrivalStartFrom: z.coerce.date().optional(),
    /** Фильтр по Waypoint.arrivalStart с типом PICKUP (конец диапазона). */
    pickupArrivalStartTo: z.coerce.date().optional(),

    /** Фильтр по завершению маршрута (время, ISO datetime). */
    courierShiftStartFrom: z.coerce.date().optional(),
    /** Верхняя граница: ни один waypoint.actualArrivalTime не позже этого момента. */
    courierShiftStartTo: z.coerce.date().optional(),

    /** Фильтр по customerId (staff list). */
    customerId: z.coerce.number().int().positive().optional(),
    /** Фильтр по courierId (staff list). */
    courierId: z.coerce.number().int().positive().optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    addDateRangeIssue(
      { from: value.createdFrom, to: value.createdTo },
      ctx,
      'created',
      'createdAt',
    );
    addDateRangeIssue(
      {
        from: value.deliveryArrivalStartFrom,
        to: value.deliveryArrivalStartTo,
      },
      ctx,
      'deliveryArrivalStart',
      'delivery waypoint arrivalStart',
    );
    addDateRangeIssue(
      {
        from: value.pickupArrivalStartFrom,
        to: value.pickupArrivalStartTo,
      },
      ctx,
      'pickupArrivalStart',
      'pickup waypoint arrivalStart',
    );
    addDateRangeIssue(
      {
        from: value.courierShiftStartFrom,
        to: value.courierShiftStartTo,
      },
      ctx,
      'courierShiftStart',
      'route completion (actualArrivalTime)',
    );
  });

export class ListCompleteRoutesQueryDto extends createZodDto(
  ListCompleteRoutesQuerySchema,
) {}
