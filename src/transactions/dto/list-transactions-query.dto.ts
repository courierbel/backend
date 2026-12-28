import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { TransactionType } from '../../generated/prisma/client';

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

export const ListTransactionsQuerySchema = z
  .object({
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(100).default(20),
    type: z
      .enum([
        TransactionType.PAYMENT,
        TransactionType.FREEZE,
        TransactionType.DEPOSIT,
        TransactionType.WITHDRAWAL,
        TransactionType.PENALTY,
        TransactionType.REWARD,
      ])
      .optional(),
    /** Подстрока по description; точное совпадение id при `#<id>`. */
    searchStr: z.string().trim().min(1).optional(),
    /** Фильтр по Transaction.createdAt (начало диапазона, включительно). */
    createdFrom: z.coerce.date().optional(),
    /** Фильтр по Transaction.createdAt (конец диапазона, включительно). */
    createdTo: z.coerce.date().optional(),
    /** Фильтр по userId (используется в admin listAll; для /me игнорируется). */
    userId: z.coerce.number().int().positive().optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    addDateRangeIssue(
      { from: value.createdFrom, to: value.createdTo },
      ctx,
      'created',
      'createdAt',
    );
  });

export class ListTransactionsQueryDto extends createZodDto(
  ListTransactionsQuerySchema,
) {}
