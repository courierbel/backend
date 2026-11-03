import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const ReportLocationSchema = z
  .object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    /** Курс, градусы 0–360. */
    heading: z.number().min(0).max(360),
    /** Скорость, м/с. */
    speed: z.number().min(0),
    /** ISO-8601: когда курьер отправил позицию с устройства. */
    sentAt: z.coerce.date(),
  })
  .strict();

export class ReportLocationDto extends createZodDto(ReportLocationSchema) {}
