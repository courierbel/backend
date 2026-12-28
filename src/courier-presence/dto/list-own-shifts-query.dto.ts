import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

function addDateRangeIssue(
  value: { from?: Date; to?: Date },
  ctx: z.RefinementCtx,
) {
  if (value.from !== undefined && value.to !== undefined && value.from > value.to) {
    ctx.addIssue({
      code: 'custom',
      path: ['to'],
      message: 'shifts range: date "to" must be greater than or equal to "from"',
    });
  }
}

export const ListOwnShiftsQuerySchema = z
  .object({
    page: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().positive().max(100).optional(),
    /** Начало диапазона: смена пересекается с [from, to]. */
    from: z.coerce.date().optional(),
    /** Конец диапазона: смена пересекается с [from, to]. */
    to: z.coerce.date().optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    addDateRangeIssue(value, ctx);
  });

export class ListOwnShiftsQueryDto extends createZodDto(
  ListOwnShiftsQuerySchema,
) {}

export function hasOwnShiftsListQuery(query: ListOwnShiftsQueryDto): boolean {
  return (
    query.page !== undefined ||
    query.limit !== undefined ||
    query.from !== undefined ||
    query.to !== undefined
  );
}
