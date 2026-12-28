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
  rewardTransaction: {
    select: {
      id: true,
      amount: true,
    },
  },
} as const satisfies Prisma.RouteInclude;

export type RouteRecord = Prisma.RouteGetPayload<{
  include: typeof routeInclude;
}>;

type RouteWaypointRecord = RouteRecord['waypoints'][number];
type RouteWaypointResponse = Omit<RouteWaypointRecord, 'publicAccessToken'>;

export type RouteResponse = Omit<
  RouteRecord,
  'paymentComponents' | 'waypoints' | 'rewardTransaction'
> & {
  paymentComponents: RoutePaymentComponents | null;
  waypoints: RouteWaypointResponse[];
  /** Вознаграждение курьера в копейках: выплаченное или рассчитанное. */
  courierRewardAmount: number | null;
};

/** Include для публичного трекинга (без customer / payment). */
export const publicTrackInclude = {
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
  courier: {
    select: {
      id: true,
      title: true,
    },
  },
} as const satisfies Prisma.RouteInclude;

type PublicTrackRouteRecord = Prisma.RouteGetPayload<{
  include: typeof publicTrackInclude;
}>;

export type PublicTrackWaypoint = Omit<
  PublicTrackRouteRecord['waypoints'][number],
  'publicAccessToken'
>;

/** Ответ публичной ссылки: все PICKUP + один DELIVERY по токену. */
export type PublicDeliveryTrackResponse = {
  routeId: number;
  estimatedTime: number;
  courier: PublicTrackRouteRecord['courier'];
  pickups: PublicTrackWaypoint[];
  delivery: PublicTrackWaypoint;
};
