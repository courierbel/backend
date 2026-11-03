import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const MarkWaypointArrivalSchema = z
  .object({
    actualArrivalTime: z.coerce.date(),
  })
  .strict();

export class MarkWaypointArrivalDto extends createZodDto(
  MarkWaypointArrivalSchema,
) {}
