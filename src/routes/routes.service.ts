import { Injectable } from '@nestjs/common';
import { CourierRewardService } from '../courier-reward/courier-reward.service';
import { CourierTrackingService } from '../courier-tracking/courier-tracking.service';
import type { CourierLocationPoint } from '../courier-tracking/courier-tracking.types';
import {
  CourierCompensationType,
  CourierShiftStatus,
  Prisma,
  WaypointType,
} from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RoutePaymentComponents } from '../tariffs/tariffs.service';
import type { PublicUser } from '../users/users.service';
import { ListCompleteRoutesQueryDto } from './dto/list-complete-routes-query.dto';
import { SearchRoutesQueryDto } from './dto/search-routes-query.dto';
import {
  publicTrackInclude,
  routeInclude,
  type PublicDeliveryTrackResponse,
  type RouteRecord,
  type RouteResponse,
} from './routes.constants';
import {
  CourierMustBeOnlineError,
  CourierProfileRequiredError,
  PickupRequiredBeforeArrivalError,
  PublicWaypointLinkNotFoundError,
  RouteAlreadyAssignedError,
  RouteCourierNotFoundError,
  RouteCustomerNotFoundError,
  RouteMustBePublishedError,
  RouteNotAssignedToCourierError,
  RouteNotFoundError,
  RouteWaypointNotFoundError,
} from './routes.errors';

export type { PublicDeliveryTrackResponse, RouteResponse } from './routes.constants';

export type PublicCourierLocationResponse = {
  location: CourierLocationPoint | null;
};

export type PaginatedRoutes = {
  items: RouteResponse[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

type RouteListQueryFilters = {
  createdFrom?: Date;
  createdTo?: Date;
  deliveryArrivalStartFrom?: Date;
  deliveryArrivalStartTo?: Date;
  pickupArrivalStartFrom?: Date;
  pickupArrivalStartTo?: Date;
  courierShiftStartFrom?: Date;
  courierShiftStartTo?: Date;
  searchStr?: string;
};

@Injectable()
export class RoutesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly courierTrackingService: CourierTrackingService,
    private readonly courierRewardService: CourierRewardService,
  ) {}

  /**
   * CUSTOMER: свои published-маршруты, ещё не завершённые
   * (≥1 waypoint без `actualArrivalTime`).
   */
  async getIncompleteForCustomer(
    customerId: number,
    query: SearchRoutesQueryDto,
  ) {
    return this.findPublishedRoutes(query, {
      customerId,
      waypoints: {
        some: { actualArrivalTime: null },
      },
    });
  }

  /**
   * CUSTOMER: свои published-маршруты, полностью завершённые
   * (есть waypoints, у всех заполнен `actualArrivalTime`).
   */
  async getCompleteForCustomer(
    customerId: number,
    query: ListCompleteRoutesQueryDto,
  ): Promise<PaginatedRoutes> {
    return this.findPublishedRoutesPaginated(
      query,
      this.buildCompleteRoutesWhere({ customerId }),
    );
  }

  /**
   * ADMIN/MODERATOR: все завершённые published-маршруты.
   */
  async getAllCompleteForStaff(
    query: ListCompleteRoutesQueryDto,
  ): Promise<PaginatedRoutes> {
    return this.findPublishedRoutesPaginated(
      query,
      this.buildCompleteRoutesWhere({
        customerId: query.customerId,
        courierId: query.courierId,
      }),
    );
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

  /**
   * ADMIN: количество published-маршрутов «в работе»
   * (назначен курьер, ≥1 waypoint без `actualArrivalTime`).
   */
  async countInProgressForAdmin(): Promise<{ count: number }> {
    const count = await this.prisma.route.count({
      where: {
        published: true,
        courierId: { not: null },
        waypoints: {
          some: { actualArrivalTime: null },
        },
      },
    });

    return { count };
  }

  /**
   * ADMIN: маршруты конкретного курьера «в работе»
   * (published, ≥1 waypoint без `actualArrivalTime`).
   */
  async getInProgressForCourierByAdmin(
    courierId: number,
    query: SearchRoutesQueryDto,
  ) {
    await this.ensureCourierExists(courierId);

    return this.findPublishedRoutes(query, {
      courierId,
      waypoints: {
        some: { actualArrivalTime: null },
      },
    });
  }

  /**
   * ADMIN: published-маршруты заказчика, ещё не завершённые
   * (≥1 waypoint без `actualArrivalTime`).
   */
  async getIncompleteForCustomerByAdmin(
    customerId: number,
    query: SearchRoutesQueryDto,
  ) {
    await this.ensureCustomerExists(customerId);
    return this.getIncompleteForCustomer(customerId, query);
  }

  /**
   * ADMIN: published-маршруты заказчика, полностью завершённые
   * (есть waypoints, у всех заполнен `actualArrivalTime`).
   */
  async getCompleteForCustomerByAdmin(
    customerId: number,
    query: SearchRoutesQueryDto,
  ) {
    await this.ensureCustomerExists(customerId);
    return this.findPublishedRoutes(
      query,
      this.buildCompleteRoutesWhere({ customerId }),
    );
  }

  /**
   * Публичный трекинг по токену DELIVERY-waypoint:
   * отдаёт все PICKUP маршрута + только этот DELIVERY.
   */
  async getByPublicAccessToken(
    token: string,
  ): Promise<PublicDeliveryTrackResponse> {
    const deliveryWaypoint = await this.prisma.waypoint.findFirst({
      where: {
        publicAccessToken: token,
        waypointType: WaypointType.DELIVERY,
        route: { published: true },
      },
      select: { id: true, routeId: true },
    });

    if (!deliveryWaypoint) {
      throw new PublicWaypointLinkNotFoundError();
    }

    const route = await this.prisma.route.findUniqueOrThrow({
      where: { id: deliveryWaypoint.routeId },
      include: publicTrackInclude,
    });

    const pickups = route.waypoints.filter(
      (waypoint) => waypoint.waypointType === WaypointType.PICKUP,
    );
    const delivery = route.waypoints.find(
      (waypoint) => waypoint.id === deliveryWaypoint.id,
    );

    if (!delivery) {
      throw new PublicWaypointLinkNotFoundError();
    }

    const allowedDeliveryIds = new Set(
      delivery.deliveries.map((link) => link.deliveryId),
    );

    return {
      routeId: route.id,
      estimatedTime: route.estimatedTime,
      courier: route.courier,
      pickups: pickups.map((pickup) =>
        this.stripPublicAccessToken({
          ...pickup,
          deliveries: pickup.deliveries.filter((link) =>
            allowedDeliveryIds.has(link.deliveryId),
          ),
        }),
      ),
      delivery: this.stripPublicAccessToken(delivery),
    };
  }

  /**
   * Live-позиция курьера для публичной ссылки получателя.
   * Невалидный токен / draft → 404.
   * location: null — нет курьера, GPS ещё нет, или забор (PICKUP) ещё не отмечен:
   * позицию показываем только после того, как курьер забрал заказ.
   */
  async getCourierLocationByPublicAccessToken(
    token: string,
  ): Promise<PublicCourierLocationResponse> {
    const deliveryWaypoint = await this.prisma.waypoint.findFirst({
      where: {
        publicAccessToken: token,
        waypointType: WaypointType.DELIVERY,
        route: { published: true },
      },
      select: {
        route: {
          select: {
            courierId: true,
            waypoints: {
              select: {
                waypointType: true,
                actualArrivalTime: true,
              },
            },
          },
        },
      },
    });

    if (!deliveryWaypoint) {
      throw new PublicWaypointLinkNotFoundError();
    }

    const { courierId, waypoints } = deliveryWaypoint.route;
    if (courierId == null) {
      return { location: null };
    }

    // Пока хотя бы один PICKUP без actualArrivalTime — заказ ещё не забран.
    const hasUnvisitedPickup = waypoints.some(
      (waypoint) =>
        waypoint.waypointType === WaypointType.PICKUP &&
        waypoint.actualArrivalTime === null,
    );
    if (hasUnvisitedPickup) {
      return { location: null };
    }

    return {
      location: this.courierTrackingService.findLatestLocation(courierId),
    };
  }

  private stripPublicAccessToken<T extends { publicAccessToken?: string | null }>(
    waypoint: T,
  ): Omit<T, 'publicAccessToken'> {
    const { publicAccessToken: _token, ...rest } = waypoint;
    return rest;
  }

  async assignCourier(
    routeId: number,
    courierId: number,
  ): Promise<RouteResponse> {
    await this.ensurePublishedRoute(routeId);
    await this.ensureCourierExists(courierId);

    const route = await this.prisma.route.update({
      where: { id: routeId },
      data: { courierId },
      include: routeInclude,
    });

    return this.toRouteResponse(route);
  }

  async claimRoute(routeId: number, user: PublicUser): Promise<RouteResponse> {
    const courierId = this.requireCourierId(user);
    await this.ensureCourierOnline(courierId);

    const route = await this.ensurePublishedRoute(routeId);

    if (route.courierId !== null && route.courierId !== courierId) {
      throw new RouteAlreadyAssignedError(routeId, route.courierId);
    }

    if (route.courierId === courierId) {
      const existing = await this.prisma.route.findUniqueOrThrow({
        where: { id: routeId },
        include: routeInclude,
      });
      return this.toRouteResponse(existing);
    }

    const updated = await this.prisma.route.update({
      where: { id: routeId },
      data: { courierId },
      include: routeInclude,
    });

    return this.toRouteResponse(updated);
  }

  /** Свободные published-маршруты без курьера. */
  async getAvailableForCourier(user: PublicUser, query: SearchRoutesQueryDto) {
    this.requireCourierId(user);

    return this.findPublishedRoutes(
      query,
      { courierId: null },
      user.courier?.compensationType,
    );
  }

  /**
   * Маршруты текущего курьера, где хотя бы у одного waypoint
   * нет `actualArrivalTime`.
   */
  async getInProgressForCourier(user: PublicUser, query: SearchRoutesQueryDto) {
    const courierId = this.requireCourierId(user);

    return this.findPublishedRoutes(
      query,
      {
        courierId,
        waypoints: {
          some: { actualArrivalTime: null },
        },
      },
      user.courier?.compensationType,
    );
  }

  /**
   * Маршруты текущего курьера, у которых у всех waypoints
   * заполнен `actualArrivalTime`.
   * Пагинированный ответ (items/total/page/limit/totalPages).
   */
  async getCompletedForCourier(
    user: PublicUser,
    query: SearchRoutesQueryDto,
  ): Promise<PaginatedRoutes> {
    const courierId = this.requireCourierId(user);

    return this.findPublishedRoutesPaginated(
      query,
      {
        courierId,
        waypoints: {
          some: {},
        },
        NOT: {
          waypoints: {
            some: { actualArrivalTime: null },
          },
        },
      },
      user.courier?.compensationType,
    );
  }

  /**
   * Детали published-маршрута для курьера:
   * свободен (`courierId = null`) или назначен этому курьеру.
   */
  async getForCourier(
    user: PublicUser,
    routeId: number,
  ): Promise<RouteResponse> {
    const courierId = this.requireCourierId(user);

    const route = await this.prisma.route.findFirst({
      where: {
        id: routeId,
        published: true,
        OR: [{ courierId: null }, { courierId }],
      },
      include: routeInclude,
    });

    if (!route) {
      throw new RouteNotFoundError(routeId);
    }

    return this.toRouteResponse(route, user.courier?.compensationType);
  }

  /**
   * Курьер отмечает прибытие: всегда текущее серверное время.
   * Ручной `actualArrivalTime` недоступен.
   */
  async markWaypointArrivalByCourier(
    routeId: number,
    waypointId: number,
    user: PublicUser,
  ): Promise<RouteResponse> {
    const courierId = this.requireCourierId(user);
    await this.ensureCourierOnline(courierId);
    const route = await this.ensurePublishedRoute(routeId);

    if (route.courierId !== courierId) {
      throw new RouteNotAssignedToCourierError(routeId);
    }

    const waypoint = await this.prisma.waypoint.findFirst({
      where: { id: waypointId, routeId },
      select: { id: true, waypointType: true },
    });

    if (!waypoint) {
      throw new RouteWaypointNotFoundError(routeId, waypointId);
    }

    if (waypoint.waypointType !== WaypointType.PICKUP) {
      const pendingPickup = await this.prisma.waypoint.findFirst({
        where: {
          routeId,
          waypointType: WaypointType.PICKUP,
          actualArrivalTime: null,
        },
        select: { id: true },
      });

      if (pendingPickup) {
        throw new PickupRequiredBeforeArrivalError(routeId);
      }
    }

    return this.setWaypointArrival(routeId, waypointId, new Date());
  }

  /**
   * Админ может вручную задать `actualArrivalTime`.
   */
  async markWaypointArrivalByAdmin(
    routeId: number,
    waypointId: number,
    actualArrivalTime: Date,
  ): Promise<RouteResponse> {
    await this.ensurePublishedRoute(routeId);
    return this.setWaypointArrival(routeId, waypointId, actualArrivalTime);
  }

  private async setWaypointArrival(
    routeId: number,
    waypointId: number,
    actualArrivalTime: Date,
  ): Promise<RouteResponse> {
    const waypoint = await this.prisma.waypoint.findFirst({
      where: { id: waypointId, routeId },
      select: { id: true },
    });

    if (!waypoint) {
      throw new RouteWaypointNotFoundError(routeId, waypointId);
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.waypoint.update({
        where: { id: waypointId },
        data: { actualArrivalTime },
      });

      await this.courierRewardService.settleIfRouteCompleted(tx, routeId);
    });

    const updated = await this.prisma.route.findUniqueOrThrow({
      where: { id: routeId },
      include: routeInclude,
    });

    return this.toRouteResponse(updated);
  }

  private buildCompleteRoutesWhere(filters: {
    customerId?: number;
    courierId?: number;
  }): Prisma.RouteWhereInput {
    return {
      ...(filters.customerId !== undefined
        ? { customerId: filters.customerId }
        : {}),
      ...(filters.courierId !== undefined
        ? { courierId: filters.courierId }
        : {}),
      waypoints: {
        some: {},
      },
      NOT: {
        waypoints: {
          some: { actualArrivalTime: null },
        },
      },
    };
  }

  private async findPublishedRoutes(
    query: SearchRoutesQueryDto,
    extraWhere: Prisma.RouteWhereInput,
    viewerCompensationType?: CourierCompensationType,
  ) {
    const base = this.buildRouteListWhere(query);
    const where: Prisma.RouteWhereInput = {
      AND: [base, extraWhere],
    };

    const routes = await this.prisma.route.findMany({
      where,
      include: routeInclude,
      orderBy: { createdAt: 'desc' },
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    });

    return routes.map((route) =>
      this.toRouteResponse(route, viewerCompensationType),
    );
  }

  private async findPublishedRoutesPaginated(
    query: ListCompleteRoutesQueryDto | SearchRoutesQueryDto,
    extraWhere: Prisma.RouteWhereInput,
    viewerCompensationType?: CourierCompensationType,
  ): Promise<PaginatedRoutes> {
    const page = query.page;
    const limit = query.limit;
    const base = this.buildRouteListWhere(query);
    const where: Prisma.RouteWhereInput = {
      AND: [base, extraWhere],
    };

    const [routes, total] = await Promise.all([
      this.prisma.route.findMany({
        where,
        include: routeInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.route.count({ where }),
    ]);

    return {
      items: routes.map((route) =>
        this.toRouteResponse(route, viewerCompensationType),
      ),
      total,
      page,
      limit,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    };
  }

  private requireCourierId(user: PublicUser): number {
    const courierId = user.courier?.id;
    if (courierId === undefined) {
      throw new CourierProfileRequiredError();
    }
    return courierId;
  }

  private async ensureCourierOnline(courierId: number): Promise<void> {
    const presence = await this.prisma.courierPresence.findUnique({
      where: { courierId },
      select: { shiftStatus: true },
    });

    if (presence?.shiftStatus !== CourierShiftStatus.ONLINE) {
      throw new CourierMustBeOnlineError();
    }
  }

  private async ensurePublishedRoute(routeId: number) {
    const route = await this.prisma.route.findUnique({
      where: { id: routeId },
      select: { id: true, published: true, courierId: true },
    });

    if (!route) {
      throw new RouteNotFoundError(routeId);
    }

    if (!route.published) {
      throw new RouteMustBePublishedError(routeId);
    }

    return route;
  }

  private async ensureCourierExists(courierId: number): Promise<void> {
    const courier = await this.prisma.courier.findUnique({
      where: { id: courierId },
      select: { id: true },
    });

    if (!courier) {
      throw new RouteCourierNotFoundError(courierId);
    }
  }

  private async ensureCustomerExists(customerId: number): Promise<void> {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
      select: { id: true },
    });

    if (!customer) {
      throw new RouteCustomerNotFoundError(customerId);
    }
  }

  private buildRouteListWhere(
    query: RouteListQueryFilters,
  ): Prisma.RouteWhereInput {
    const and: Prisma.RouteWhereInput[] = [{ published: true }];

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

    const completedInShift = this.buildCompletedInShiftRangeWhere(
      query.courierShiftStartFrom,
      query.courierShiftStartTo,
    );
    if (completedInShift) {
      and.push(completedInShift);
    }

    if (query.searchStr) {
      and.push(this.buildSearchStrWhere(query.searchStr));
    }

    if (and.length === 1) {
      return and[0];
    }

    return { AND: and };
  }

  /**
   * OR по адресам, телефонам, id доставки, имени заказчика/курьера
   * и названиям позиций посылки.
   */
  private buildSearchStrWhere(searchStr: string): Prisma.RouteWhereInput {
    const contains: Prisma.StringFilter = {
      contains: searchStr,
      mode: 'insensitive',
    };

    const or: Prisma.RouteWhereInput[] = [
      {
        waypoints: {
          some: {
            OR: [{ address: contains }, { phone: contains }],
          },
        },
      },
      {
        waypoints: {
          some: {
            deliveries: {
              some: {
                delivery: {
                  items: {
                    some: { title: contains },
                  },
                },
              },
            },
          },
        },
      },
      {
        customer: {
          OR: [{ title: contains }, { user: { phone: contains } }],
        },
      },
      {
        courier: {
          OR: [{ title: contains }, { user: { phone: contains } }],
        },
      },
    ];

    if (searchStr.startsWith('#')) {
      const deliveryId = Number.parseInt(searchStr.slice(1), 10);
      if (
        Number.isInteger(deliveryId) &&
        deliveryId > 0 &&
        String(deliveryId) === searchStr.slice(1)
      ) {
        or.push({
          waypoints: {
            some: {
              deliveries: {
                some: { deliveryId },
              },
            },
          },
        });
      }
    }

    return { OR: or };
  }

  /**
   * Завершённые маршруты в окне смены (точное datetime, без обрезки до дня):
   * 1) все waypoints посещены (actualArrivalTime != null);
   * 2) хотя бы один actualArrivalTime в [from, to];
   * 3) ни один actualArrivalTime не позже `to`.
   *
   * Вместе это эквивалентно: max(actualArrivalTime) ∈ [from, to]
   * (при заданных границах) — момент завершения последнего waypoint.
   */
  private buildCompletedInShiftRangeWhere(
    from?: Date,
    to?: Date,
  ): Prisma.RouteWhereInput | undefined {
    if (from === undefined && to === undefined) {
      return undefined;
    }

    const and: Prisma.RouteWhereInput[] = [
      { waypoints: { some: {} } },
      {
        NOT: {
          waypoints: {
            some: { actualArrivalTime: null },
          },
        },
      },
    ];

    const inRange: Prisma.DateTimeFilter = {
      ...(from !== undefined ? { gte: from } : {}),
      ...(to !== undefined ? { lte: to } : {}),
    };

    and.push({
      waypoints: {
        some: { actualArrivalTime: inRange },
      },
    });

    if (to !== undefined) {
      and.push({
        NOT: {
          waypoints: {
            some: { actualArrivalTime: { gt: to } },
          },
        },
      });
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

  private toRouteResponse(
    route: RouteRecord,
    viewerCompensationType?: CourierCompensationType,
  ): RouteResponse {
    const { rewardTransaction, ...rest } = route;
    const paymentComponents = this.parsePaymentComponents(
      route.paymentComponents,
    );
    const compensationType =
      route.courier?.compensationType ?? viewerCompensationType ?? null;

    return {
      ...rest,
      paymentComponents,
      courierRewardAmount: this.courierRewardService.resolveAmount(
        compensationType,
        {
          paymentAmount: route.paymentAmount,
          paymentComponents,
          rewardTransaction,
        },
      ),
      waypoints: route.waypoints.map((waypoint) => {
        const { publicAccessToken: _token, ...waypointRest } = waypoint;
        return waypointRest;
      }),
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
