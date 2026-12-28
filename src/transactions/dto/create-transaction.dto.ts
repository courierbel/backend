import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { TransactionType } from '../../generated/prisma/client';

export const CreateTransactionSchema = z
  .object({
    type: z.enum([
      TransactionType.PAYMENT,
      TransactionType.FREEZE,
      TransactionType.DEPOSIT,
      TransactionType.WITHDRAWAL,
      TransactionType.PENALTY,
    ]),
    amount: z.number().int().positive(),
    description: z.string().trim().min(1),
  })
  .strict();

export class CreateTransactionDto extends createZodDto(CreateTransactionSchema) {}
