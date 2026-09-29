import { Injectable } from '@nestjs/common';
import { Prisma, WaypointType } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RoutePaymentComponents } from '../tariffs/tariffs.service';
import { SearchRoutesQueryDto } from './dto/search-routes-query.dto';
import {
  routeInclude,
  type RouteRecord,
  type RouteResponse,
} from './routes.constants';

export type { RouteResponse } from './routes.constants';

@Injectable()
export class RoutesService {
  constructor(private readonly prisma: PrismaService) {}

  async getAllForCustomer(customerId: number, query: SearchRoutesQueryDto) {
    const routes = await this.prisma.route.findMany({
      where: { ...this.buildRouteListWhere(query, customerId), published: true },
      include: routeInclude,
      orderBy: { createdAt: 'desc' },
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    });

    return routes.map((route) => this.toRouteResponse(route));
  }

  async getForCustomer(customerId: number, routeId: string) {
    const route = await this.prisma.route.findUniqueOrThrow({
      where: {
        id: parseInt(routeId),
        customer: {
          id: customerId,
        },
      },
      include: routeInclude,
    });

    return this.toRouteResponse(route);
  }

  async getAllForAdmin(query: SearchRoutesQueryDto) {
    const routes = await this.prisma.route.findMany({
      where: this.buildRouteListWhere(query),
      include: routeInclude,
      orderBy: { createdAt: 'desc' },
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    });

    return routes.map((route) => this.toRouteResponse(route));
  }

  async getForAdmin(routeId: string) {
    const route = await this.prisma.route.findUniqueOrThrow({
      where: {
        id: parseInt(routeId),
      },
      include: routeInclude,
    });

    return this.toRouteResponse(route);
  }

  private buildRouteListWhere(
    query: SearchRoutesQueryDto,
    customerId?: number,
  ): Prisma.RouteWhereInput {
    const and: Prisma.RouteWhereInput[] = [{ published: true }];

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

  private toRouteResponse(route: RouteRecord): RouteResponse {
    return {
      ...route,
      paymentComponents: this.parsePaymentComponents(route.paymentComponents),
    };
  }

  private parsePaymentComponents(
    value: Prisma.JsonValue | null,
  ): RoutePaymentComponents | null {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
      return null;
    }

    return value as unknown as RoutePaymentComponents;
  }
}
