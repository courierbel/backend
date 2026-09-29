import { Prisma } from '../generated/prisma/client';
import { RoutePaymentComponents } from '../tariffs/tariffs.service';

export const routeInclude = {
  waypoints: {
    include: {
      deliveries: {
        include: {
          delivery: {
            include: {
              items: true,
            },
          },
        },
      },
      waypointToZones: {
        include: {
          zone: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      },
    },
  },
  customer: {
    include: {
      legalData: true,
    },
  },
  courier: true,
} as const satisfies Prisma.RouteInclude;

export type RouteRecord = Prisma.RouteGetPayload<{
  include: typeof routeInclude;
}>;

export type RouteResponse = Omit<RouteRecord, 'paymentComponents'> & {
  paymentComponents: RoutePaymentComponents | null;
};
