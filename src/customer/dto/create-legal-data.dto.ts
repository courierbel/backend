import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const CreateLegalDataSchema = z
  .object({
    organizationName: z.string().trim().min(1).optional(),
    unp: z.string().trim().min(1).optional(),
    address: z.string().trim().min(1).optional(),
    phone: z.string().trim().min(9).optional(),
    email: z.email().optional(),
    postcode: z.string().trim().min(1).optional(),
    responsiblePerson: z.string().trim().min(1).optional(),
    basedOn: z.string().trim().min(1).optional(),
    currentAccount: z.string().trim().min(1).optional(),
    bankName: z.string().trim().min(1).optional(),
    bankBin: z.string().trim().min(1).optional(),
    bankAddress: z.string().trim().min(1).optional(),
    bankPostcode: z.string().trim().min(1).optional(),
  })
  .strict();

export class CreateLegalDataDto extends createZodDto(CreateLegalDataSchema) {}
