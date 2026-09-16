import { Injectable } from '@nestjs/common';
import { Prisma, WaypointType } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  DeliveryPriceBreakdown,
  TariffsService,
} from '../tariffs/tariffs.service';
import type { PublicUser } from '../users/users.service';
import { CreateRouteDto } from './dto/create-route.dto';
import { RouteDistanceService } from './route-distance.service';
import type { PathZoneSegment } from './route-zone-geometry';
import {
  CustomerProfileRequiredError,
  RouteAlreadyExistsError,
  RouteZonesNotInitializedError,
} from './routes.errors';
import { SearchRoutesQueryDto } from './dto/search-routes-query.dto';

const routeInclude = {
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
    },
  },
  routeToZones: {
    include: {
      zone: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  },
  customer: {
    include: {
      legalData: true,
    }
  },
  courier: true,
} as const satisfies Prisma.RouteInclude;

type PreparedRouteCreate = {
  duration: number;
  segments: readonly PathZoneSegment[];
  price: DeliveryPriceBreakdown;
  zoneIds: { inside: number; outside: number };
};

type CreateDeliveryInput = CreateRouteDto['deliveries'][number];
type CreateWaypointInput = CreateRouteDto['waypoints'][number];

@Injectable()
export class RoutesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly routeDistanceService: RouteDistanceService,
    private readonly tariffsService: TariffsService,
  ) {}

  async create(data: CreateRouteDto, user: PublicUser) {
    const customerId = this.requireCustomerId(user);
    const prepared = await this.prepareRouteCreate(data);

    try {
      return await this.prisma.$transaction(async (tx) => {
        const route = await this.createRouteRecord(tx, customerId, prepared);
        const deliveries = await this.createDeliveries(tx, data.deliveries);
        await this.createWaypoints(tx, route.id, data.waypoints, deliveries);

        return tx.route.findUniqueOrThrow({
          where: { id: route.id },
          include: routeInclude,
        });
      });
    } catch (error) {
      this.rethrowCreateError(error, customerId);
    }
  }

  async getAllForCustomer(customerId: number, query: SearchRoutesQueryDto) {
    return await this.prisma.route.findMany({
      where: this.buildRouteListWhere(query, customerId),
      include: routeInclude,
      orderBy: { createdAt: 'desc' },
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    });
  }

  async getForCustomer(customerId: number, routeId: string) {
    return await this.prisma.route.findUniqueOrThrow({
      where: {
        id: parseInt(routeId),
        customer: {
          id: customerId,
        },
      },
      include: routeInclude,
    });
  }

  async getAllForAdmin(query: SearchRoutesQueryDto) {
    return await this.prisma.route.findMany({
      where: this.buildRouteListWhere(query),
      include: routeInclude,
      orderBy: { createdAt: 'desc' },
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    });
  }

  async getForAdmin(routeId: string) {
    return await this.prisma.route.findUniqueOrThrow({
      where: {
        id: parseInt(routeId),
      },
      include: routeInclude,
    });
  }

  private buildRouteListWhere(
    query: SearchRoutesQueryDto,
    customerId?: number,
  ): Prisma.RouteWhereInput {
    const and: Prisma.RouteWhereInput[] = [];

    if (customerId !== undefined) {
      and.push({ customerId });
    }

    const createdAt = this.buildInclusiveDateRange(
      query.createdFrom,
      query.createdTo,
    );
    if (createdAt) {
      and.push({ createdAt });
    }

    const deliveryArrivalStart = this.buildInclusiveDateRange(
      query.deliveryArrivalStartFrom,
      query.deliveryArrivalStartTo,
    );
    if (deliveryArrivalStart) {
      and.push({
        waypoints: {
          some: {
            waypointType: WaypointType.DELIVERY,
            arrivalStart: deliveryArrivalStart,
          },
        },
      });
    }

    const pickupArrivalStart = this.buildInclusiveDateRange(
      query.pickupArrivalStartFrom,
      query.pickupArrivalStartTo,
    );
    if (pickupArrivalStart) {
      and.push({
        waypoints: {
          some: {
            waypointType: WaypointType.PICKUP,
            arrivalStart: pickupArrivalStart,
          },
        },
      });
    }

    if (and.length === 0) {
      return {};
    }

    if (and.length === 1) {
      return and[0];
    }

    return { AND: and };
  }

  private buildInclusiveDateRange(
    from?: Date,
    to?: Date,
  ): Prisma.DateTimeFilter | undefined {
    if (from === undefined && to === undefined) {
      return undefined;
    }

    return {
      ...(from !== undefined ? { gte: this.toStartOfDay(from) } : {}),
      ...(to !== undefined ? { lte: this.toEndOfDay(to) } : {}),
    };
  }

  private toEndOfDay(date: Date): Date {
    const end = new Date(date);
    end.setHours(23, 59, 59, 999);
    return end;
  }

  private toStartOfDay(date: Date): Date {
    const start = new Date(date);
    start.setHours(0, 0, 0, 0);
    return start;
  }

  private requireCustomerId(user: PublicUser): number {
    const customerId = user.customer?.id;
    if (customerId === undefined) {
      throw new CustomerProfileRequiredError();
    }

    return customerId;
  }

  private async prepareRouteCreate(
    data: CreateRouteDto,
  ): Promise<PreparedRouteCreate> {
    const routeGeometry = await this.routeDistanceService.fetchRouteGeometry(
      data.waypoints.map((waypoint) => ({
        latitude: waypoint.latitude,
        longitude: waypoint.longitude,
      })),
    );

    const routeZones = this.routeDistanceService.splitPathByZoneA(
      routeGeometry.points,
    );
    const price = this.tariffsService.calculateDeliveryPrice(
      routeZones.outsideMeters,
      data.waypoints.length,
    );
    const zoneIds = await this.loadZoneIdsByName();

    return {
      duration: routeGeometry.duration,
      segments: routeZones.segments,
      price,
      zoneIds,
    };
  }

  private async loadZoneIdsByName(): Promise<{
    inside: number;
    outside: number;
  }> {
    const zones = await this.prisma.routeZone.findMany({
      where: {
        name: { in: ['A', 'Outside'] },
      },
      select: { id: true, name: true },
    });

    const inside = zones.find((zone) => zone.name === 'A')?.id;
    const outside = zones.find((zone) => zone.name === 'Outside')?.id;

    if (inside === undefined || outside === undefined) {
      throw new RouteZonesNotInitializedError();
    }

    return { inside, outside };
  }

  private async createRouteRecord(
    tx: Prisma.TransactionClient,
    customerId: number,
    prepared: PreparedRouteCreate,
  ) {
    return tx.route.create({
      data: {
        paymentAmount: prepared.price.totalPrice,
        paymentComponents: {
          basePrice: prepared.price.basePrice,
          outsidePrice: prepared.price.outsidePrice,
          outsideKm: prepared.price.outsideKm,
        },
        estimatedTime: prepared.duration,
        customer: { connect: { id: customerId } },
        routeToZones: {
          create: prepared.segments.map((segment) => ({
            zone: {
              connect: {
                id: segment.inside
                  ? prepared.zoneIds.inside
                  : prepared.zoneIds.outside,
              },
            },
            distance: Math.round(segment.distanceMeters),
            path: segment.points,
          })),
        },
      },
    });
  }

  private async createDeliveries(
    tx: Prisma.TransactionClient,
    deliveries: CreateDeliveryInput[],
  ) {
    return Promise.all(
      deliveries.map((delivery) =>
        tx.delivery.create({
          data: {
            items: {
              create: delivery.items.map((item) => ({
                title: item.title,
                price: item.price,
                quantity: item.quantity,
                isPrepared: item.isPrepared,
                isReturned: item.isReturned,
              })),
            },
          },
        }),
      ),
    );
  }

  private async createWaypoints(
    tx: Prisma.TransactionClient,
    routeId: number,
    waypoints: CreateWaypointInput[],
    deliveries: { id: number }[],
  ) {
    for (const waypoint of waypoints) {
      await tx.waypoint.create({
        data: {
          routeId,
          address: waypoint.address,
          phone: waypoint.phone,
          latitude: waypoint.latitude,
          longitude: waypoint.longitude,
          entrance: waypoint.entrance,
          floor: waypoint.floor,
          apartment: waypoint.apartment,
          waypointType: waypoint.waypointType,
          arrivalStart: waypoint.arrivalStart,
          arrivalEnd: waypoint.arrivalEnd,
          comment: waypoint.comment,
          deliveries: {
            create: waypoint.deliveryIndexes.map((idx) => ({
              deliveryId: deliveries[idx].id,
            })),
          },
        },
      });
    }
  }

  private rethrowCreateError(error: unknown, customerId: number): never {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new RouteAlreadyExistsError(customerId);
    }

    throw error;
  }
}
