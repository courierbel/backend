import { Injectable } from '@nestjs/common';
import {
  Prisma,
  Role,
  TransactionType,
  WaypointType,
} from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  emptyPaymentComponents,
  routePaymentWindowKey,
  RoutePaymentComponents,
  TariffsService,
} from '../../tariffs/tariffs.service';
import { TransactionsService } from '../../transactions/transactions.service';
import type { PublicUser } from '../../users/users.service';
import { RouteDistanceService } from '../distance/route-distance.service';
import type { PathZoneSegment } from '../distance/route-zone-geometry';
import { generatePublicAccessToken } from '../public-access-token';
import { routeInclude, type RouteResponse } from '../routes.constants';
import {
  CustomerProfileRequiredError,
  DraftCannotDeleteLastPickupError,
  DraftCannotDeleteVisitedWaypointError,
  DraftDeliveryWaypointRequiredError,
  DraftNotReadyToPublishError,
  DraftPickupAlreadyExistsError,
  DraftPickupRequiredError,
  DraftRouteAlreadyPublishedError,
  DraftRouteCompletedError,
  DraftRouteHasCourierError,
  DraftRouteNotFoundError,
  DraftRouteNotPublishedError,
  DraftWaypointNotFoundError,
  RouteCustomerNotFoundError,
  RouteZonesNotInitializedError,
} from '../routes.errors';
import {
  CreateDraftDeliveryWaypointDto,
  CreateDraftPickupWaypointDto,
  UpdateDraftDeliveryItemsDto,
  UpdateDraftWaypointDto,
} from './dto/draft-route.dto';

type DraftWaypoint = {
  id: number;
  waypointType: WaypointType | null;
  address: string;
  phone: string | null;
  latitude: number;
  longitude: number;
  entrance: string | null;
  floor: string | null;
  apartment: string | null;
  comment: string | null;
  arrivalStart: Date | null;
  arrivalEnd: Date | null;
  actualArrivalTime: Date | null;
};

type DraftRouteRecord = {
  id: number;
  customerId: number;
  published: boolean;
  paymentAmount: number;
  estimatedTime: number;
  paymentComponents: Prisma.JsonValue | null;
  paymentTransactionId: number | null;
  waypoints: DraftWaypoint[];
};

type DraftMutationResult = {
  id: number;
  paymentAmount: number;
  estimatedTime: number;
  paymentComponents: RoutePaymentComponents;
  /** Публичный токен ссылки (только при создании DELIVERY). */
  publicAccessToken?: string;
};

@Injectable()
export class DraftRoutesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly routeDistanceService: RouteDistanceService,
    private readonly tariffsService: TariffsService,
    private readonly transactionsService: TransactionsService,
  ) {}

  async createDraft(user: PublicUser): Promise<{ id: number }> {
    const customerId = this.requireCustomerId(user);

    const route = await this.prisma.route.create({
      data: {
        customerId,
        published: false,
        paymentComponents: emptyPaymentComponents(),
      },
      select: { id: true },
    });

    return { id: route.id };
  }

  async getDraft(routeId: number, user: PublicUser): Promise<RouteResponse> {
    const route = await this.findRouteForEditor(routeId, user);

    if (!route) {
      throw new DraftRouteNotFoundError(routeId);
    }

    if (!this.isAdmin(user) && route.published) {
      throw new DraftRouteNotFoundError(routeId);
    }

    if (this.isAdmin(user) && route.published) {
      this.assertAdminCanEditPublishedRoute(route);
    }

    const { rewardTransaction, ...rest } = route;
    void rewardTransaction;

    return {
      ...rest,
      paymentComponents: this.parsePaymentComponents(route.paymentComponents),
      courierRewardAmount: null,
    };
  }

  async addPickup(
    routeId: number,
    user: PublicUser,
    dto: CreateDraftPickupWaypointDto,
  ): Promise<DraftMutationResult> {
    const route = await this.getEditableDraft(routeId, user);

    if (this.pickupsOf(route).length > 0) {
      throw new DraftPickupAlreadyExistsError(routeId);
    }

    const waypoint = await this.prisma.waypoint.create({
      data: {
        routeId,
        waypointType: WaypointType.PICKUP,
        address: dto.address,
        phone: dto.phone,
        latitude: dto.latitude,
        longitude: dto.longitude,
        entrance: dto.entrance,
        floor: dto.floor,
        apartment: dto.apartment,
        comment: dto.comment,
        arrivalStart: dto.arrivalStart,
        arrivalEnd: dto.arrivalEnd,
      },
    });

    const pickup = this.toDraftWaypoint(waypoint);
    const deliveries = this.deliveriesOf(route);
    let paymentComponents = this.parsePaymentComponents(
      route.paymentComponents,
    );

    if (deliveries.length > 0) {
      const deliveryIdsByWaypoint =
        await this.loadDeliveryIdsByDeliveryWaypoints(
          deliveries.map((item) => item.id),
        );

      await this.prisma.deliveryOnWaypoint.createMany({
        data: deliveries.flatMap((deliveryWaypoint) =>
          (deliveryIdsByWaypoint.get(deliveryWaypoint.id) ?? []).map(
            (deliveryId) => ({
              deliveryId,
              waypointId: pickup.id,
            }),
          ),
        ),
      });

      paymentComponents = await this.recalculateSequentialChain({
        routeId: route.id,
        pickup,
        deliveries,
        existingComponents: paymentComponents,
      });
    }

    return this.mutationResult(pickup.id, paymentComponents);
  }

  async addDelivery(
    routeId: number,
    user: PublicUser,
    dto: CreateDraftDeliveryWaypointDto,
  ): Promise<DraftMutationResult> {
    const route = await this.getEditableDraft(routeId, user);
    const pickup = this.requirePickup(route);

    const { deliveryWaypointId, publicAccessToken } =
      await this.prisma.$transaction(async (tx) => {
        const delivery = await tx.delivery.create({
          data: {
            items: {
              create: dto.delivery.items.map((item) => ({
                title: item.title,
                price: item.price,
                quantity: item.quantity,
                isPrepared: item.isPrepared,
                isReturned: item.isReturned,
              })),
            },
          },
        });

        const waypoint = await tx.waypoint.create({
          data: {
            routeId,
            waypointType: WaypointType.DELIVERY,
            address: dto.address,
            phone: dto.phone,
            latitude: dto.latitude,
            longitude: dto.longitude,
            entrance: dto.entrance,
            floor: dto.floor,
            apartment: dto.apartment,
            comment: dto.comment,
            arrivalStart: dto.arrivalStart,
            arrivalEnd: dto.arrivalEnd,
            publicAccessToken: generatePublicAccessToken(),
            deliveries: {
              create: [{ deliveryId: delivery.id }],
            },
          },
          select: { id: true, publicAccessToken: true },
        });

        await tx.deliveryOnWaypoint.create({
          data: {
            deliveryId: delivery.id,
            waypointId: pickup.id,
          },
        });

        return {
          deliveryWaypointId: waypoint.id,
          publicAccessToken: waypoint.publicAccessToken!,
        };
      });

    const deliveryWaypoint: DraftWaypoint = {
      id: deliveryWaypointId,
      waypointType: WaypointType.DELIVERY,
      address: dto.address,
      phone: dto.phone ?? null,
      latitude: dto.latitude,
      longitude: dto.longitude,
      entrance: dto.entrance ?? null,
      floor: dto.floor ?? null,
      apartment: dto.apartment ?? null,
      comment: dto.comment ?? null,
      arrivalStart: dto.arrivalStart ?? null,
      arrivalEnd: dto.arrivalEnd ?? null,
      actualArrivalTime: null,
    };

    const deliveries = [...this.deliveriesOf(route), deliveryWaypoint];
    const paymentComponents = await this.recalculateSequentialChain({
      routeId: route.id,
      pickup,
      deliveries,
      existingComponents: this.parsePaymentComponents(route.paymentComponents),
    });

    return {
      ...this.mutationResult(deliveryWaypointId, paymentComponents),
      publicAccessToken,
    };
  }

  async updateWaypoint(
    routeId: number,
    waypointId: number,
    user: PublicUser,
    dto: UpdateDraftWaypointDto,
  ): Promise<DraftMutationResult> {
    const route = await this.getEditableDraft(routeId, user);
    const waypoint = route.waypoints.find((item) => item.id === waypointId);

    if (!waypoint) {
      throw new DraftWaypointNotFoundError(routeId, waypointId);
    }

    const coordsChanged = this.coordsChanged(waypoint, dto);
    const windowChanged = this.windowChanged(waypoint, dto);

    const updated = await this.prisma.waypoint.update({
      where: { id: waypointId },
      data: {
        ...(dto.address !== undefined ? { address: dto.address } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
        ...(dto.latitude !== undefined ? { latitude: dto.latitude } : {}),
        ...(dto.longitude !== undefined ? { longitude: dto.longitude } : {}),
        ...(dto.entrance !== undefined ? { entrance: dto.entrance } : {}),
        ...(dto.floor !== undefined ? { floor: dto.floor } : {}),
        ...(dto.apartment !== undefined ? { apartment: dto.apartment } : {}),
        ...(dto.comment !== undefined ? { comment: dto.comment } : {}),
        ...(dto.arrivalStart !== undefined
          ? { arrivalStart: dto.arrivalStart }
          : {}),
        ...(dto.arrivalEnd !== undefined ? { arrivalEnd: dto.arrivalEnd } : {}),
      },
    });

    const nextWaypoint = this.toDraftWaypoint(updated);
    let paymentComponents = this.parsePaymentComponents(
      route.paymentComponents,
    );

    if (waypoint.waypointType === WaypointType.DELIVERY) {
      const pickup = this.requirePickup(route);
      const deliveries = this.deliveriesOf(route).map((item) =>
        item.id === nextWaypoint.id ? nextWaypoint : item,
      );

      if (coordsChanged) {
        paymentComponents = await this.recalculateSequentialChain({
          routeId: route.id,
          pickup,
          deliveries,
          existingComponents: paymentComponents,
        });
      } else if (windowChanged) {
        paymentComponents = await this.recalculateDeliveryWindowOnly({
          routeId: route.id,
          delivery: nextWaypoint,
          existingComponents: paymentComponents,
        });
      }
    } else if (waypoint.waypointType === WaypointType.PICKUP) {
      const deliveries = this.deliveriesOf(route);

      if (coordsChanged && deliveries.length > 0) {
        paymentComponents = await this.recalculateSequentialChain({
          routeId: route.id,
          pickup: nextWaypoint,
          deliveries,
          existingComponents: paymentComponents,
        });
      }
    }

    return this.mutationResult(waypointId, paymentComponents);
  }

  async updateDeliveryItems(
    routeId: number,
    waypointId: number,
    user: PublicUser,
    dto: UpdateDraftDeliveryItemsDto,
  ): Promise<DraftMutationResult> {
    const route = await this.getEditableDraft(routeId, user);
    const waypoint = route.waypoints.find((item) => item.id === waypointId);

    if (!waypoint) {
      throw new DraftWaypointNotFoundError(routeId, waypointId);
    }

    if (waypoint.waypointType !== WaypointType.DELIVERY) {
      throw new DraftDeliveryWaypointRequiredError(routeId, waypointId);
    }

    const links = await this.prisma.deliveryOnWaypoint.findMany({
      where: { waypointId },
      select: { deliveryId: true },
    });

    if (links.length === 0) {
      throw new DraftWaypointNotFoundError(routeId, waypointId);
    }

    const deliveryIds = [...new Set(links.map((link) => link.deliveryId))];

    await this.prisma.$transaction(async (tx) => {
      for (const deliveryId of deliveryIds) {
        await tx.deliveryItem.deleteMany({ where: { deliveryId } });
        await tx.deliveryItem.createMany({
          data: dto.items.map((item) => ({
            deliveryId,
            title: item.title,
            price: item.price,
            quantity: item.quantity,
            isPrepared: item.isPrepared,
            isReturned: item.isReturned,
          })),
        });
      }
    });

    return this.mutationResult(
      waypointId,
      this.parsePaymentComponents(route.paymentComponents),
    );
  }

  async deleteWaypoint(
    routeId: number,
    waypointId: number,
    user: PublicUser,
  ): Promise<DraftMutationResult> {
    const route = await this.getEditableDraft(routeId, user);
    const waypoint = route.waypoints.find((item) => item.id === waypointId);

    if (!waypoint) {
      throw new DraftWaypointNotFoundError(routeId, waypointId);
    }

    if (waypoint.actualArrivalTime != null) {
      throw new DraftCannotDeleteVisitedWaypointError(routeId, waypointId);
    }

    if (waypoint.waypointType === WaypointType.DELIVERY) {
      return this.deleteDeliveryWaypoint(route, waypoint);
    }

    if (waypoint.waypointType === WaypointType.PICKUP) {
      return this.deletePickupWaypoint(route, waypoint);
    }

    throw new DraftWaypointNotFoundError(routeId, waypointId);
  }

  async publish(routeId: number, user: PublicUser): Promise<RouteResponse> {
    const route = await this.getEditableDraft(routeId, user);

    const pickups = this.pickupsOf(route);
    const deliveries = this.deliveriesOf(route);

    if (pickups.length !== 1 || deliveries.length === 0) {
      throw new DraftNotReadyToPublishError(routeId);
    }

    const paymentComponents = this.parsePaymentComponents(
      route.paymentComponents,
    );

    if (paymentComponents.distance.duration <= 0) {
      throw new DraftNotReadyToPublishError(routeId);
    }

    for (const delivery of deliveries) {
      if (!paymentComponents.windows[routePaymentWindowKey(delivery.id)]) {
        throw new DraftNotReadyToPublishError(routeId);
      }
    }

    const paymentAmount = paymentComponents.totalPrice;
    const payerUserId = await this.resolvePayerUserId(route.customerId, user);

    await this.prisma.$transaction(async (tx) => {
      let paymentTransactionId = route.paymentTransactionId;

      if (paymentAmount > 0) {
        if (paymentTransactionId == null) {
          const freeze = await this.transactionsService.apply(
            payerUserId,
            {
              type: TransactionType.FREEZE,
              amount: paymentAmount,
              description: `Заморозка оплаты маршрута #${routeId}`,
            },
            tx,
          );
          paymentTransactionId = freeze.id;
        } else {
          await this.transactionsService.adjustFreeze(
            paymentTransactionId,
            paymentAmount,
            tx,
          );
        }
      } else if (paymentTransactionId != null) {
        await this.transactionsService.releaseFreeze(paymentTransactionId, tx);
        paymentTransactionId = null;
      }

      await tx.route.update({
        where: { id: routeId },
        data: {
          published: true,
          paymentAmount,
          paymentComponents,
          paymentTransactionId,
        },
      });
    });

    const published = await this.prisma.route.findUniqueOrThrow({
      where: { id: routeId },
      include: routeInclude,
    });

    const { rewardTransaction, ...rest } = published;
    void rewardTransaction;

    return {
      ...rest,
      paymentComponents,
      courierRewardAmount: null,
    };
  }

  async unpublish(routeId: number, user: PublicUser): Promise<RouteResponse> {
    const route = await this.findRouteForEditor(routeId, user);

    if (!route) {
      throw new DraftRouteNotFoundError(routeId);
    }

    if (!route.published) {
      throw new DraftRouteNotPublishedError(routeId);
    }

    if (route.courierId != null) {
      throw new DraftRouteHasCourierError(routeId);
    }

    const updated = await this.prisma.route.update({
      where: { id: routeId },
      data: { published: false },
      include: routeInclude,
    });

    const { rewardTransaction, ...rest } = updated;
    void rewardTransaction;

    return {
      ...rest,
      paymentComponents: this.parsePaymentComponents(updated.paymentComponents),
      courierRewardAmount: null,
    };
  }

  private async deleteDeliveryWaypoint(
    route: DraftRouteRecord,
    waypoint: DraftWaypoint,
  ): Promise<DraftMutationResult> {
    const links = await this.prisma.deliveryOnWaypoint.findMany({
      where: { waypointId: waypoint.id },
      select: { deliveryId: true },
    });
    const deliveryIds = [...new Set(links.map((link) => link.deliveryId))];

    await this.prisma.$transaction(async (tx) => {
      await tx.waypointToZone.deleteMany({
        where: { waypointId: waypoint.id },
      });
      await tx.waypoint.delete({ where: { id: waypoint.id } });

      if (deliveryIds.length > 0) {
        await tx.delivery.deleteMany({
          where: { id: { in: deliveryIds } },
        });
      }
    });

    const remainingDeliveries = this.deliveriesOf(route).filter(
      (item) => item.id !== waypoint.id,
    );
    let paymentComponents = this.tariffsService.removeWindowByDeliveryWaypointId(
      this.parsePaymentComponents(route.paymentComponents),
      waypoint.id,
    );

    if (remainingDeliveries.length > 0) {
      paymentComponents = await this.recalculateSequentialChain({
        routeId: route.id,
        pickup: this.requirePickup(route),
        deliveries: remainingDeliveries,
        existingComponents: paymentComponents,
      });
    } else {
      paymentComponents = this.tariffsService.setDistance(
        paymentComponents,
        this.tariffsService.calculateDistancePrice({
          outsideMeters: 0,
          duration: 0,
        }),
      );
      await this.persistPayment(route.id, paymentComponents);
    }

    return this.mutationResult(waypoint.id, paymentComponents);
  }

  private async deletePickupWaypoint(
    route: DraftRouteRecord,
    waypoint: DraftWaypoint,
  ): Promise<DraftMutationResult> {
    const deliveries = this.deliveriesOf(route);

    if (deliveries.length > 0) {
      throw new DraftCannotDeleteLastPickupError(route.id);
    }

    await this.prisma.waypoint.delete({ where: { id: waypoint.id } });

    const paymentComponents = emptyPaymentComponents();
    await this.persistPayment(route.id, paymentComponents);

    return this.mutationResult(waypoint.id, paymentComponents);
  }

  private async recalculateSequentialChain(params: {
    routeId: number;
    pickup: DraftWaypoint;
    deliveries: DraftWaypoint[];
    existingComponents: RoutePaymentComponents;
  }): Promise<RoutePaymentComponents> {
    const { routeId, pickup, deliveries, existingComponents } = params;

    if (deliveries.length === 0) {
      const cleared = this.tariffsService.setDistance(
        { ...existingComponents, windows: {} },
        this.tariffsService.calculateDistancePrice({
          outsideMeters: 0,
          duration: 0,
        }),
      );
      await this.persistPayment(routeId, cleared);
      return cleared;
    }

    const orderedDeliveries = [...deliveries].sort((a, b) => a.id - b.id);
    const distances =
      await this.routeDistanceService.calculatePickupToDeliveryDistances([
        {
          latitude: pickup.latitude,
          longitude: pickup.longitude,
          waypointType: WaypointType.PICKUP,
        },
        ...orderedDeliveries.map((delivery) => ({
          latitude: delivery.latitude,
          longitude: delivery.longitude,
          waypointType: WaypointType.DELIVERY,
        })),
      ]);

    let paymentComponents = this.tariffsService.setDistance(
      existingComponents,
      this.tariffsService.calculateDistancePrice({
        outsideMeters: distances.outsideMeters,
        duration: distances.duration,
      }),
    );

    const windows: RoutePaymentComponents['windows'] = {};
    for (const delivery of orderedDeliveries) {
      const window = this.tariffsService.calculateWindowPrice({
        deliveryWaypointId: delivery.id,
        arrivalStart: delivery.arrivalStart,
        arrivalEnd: delivery.arrivalEnd,
      });
      windows[routePaymentWindowKey(delivery.id)] = window;
    }
    paymentComponents = this.tariffsService.withTotal({
      ...paymentComponents,
      windows,
    });

    const zoneIds = await this.loadZoneIdsByName();
    const prepared: Array<{
      deliveryWaypointId: number;
      segments: readonly PathZoneSegment[];
    }> = distances.legs.map((leg, index) => ({
      deliveryWaypointId: orderedDeliveries[index].id,
      segments: leg.segments,
    }));

    await this.prisma.$transaction(async (tx) => {
      for (const item of prepared) {
        await tx.waypointToZone.deleteMany({
          where: { waypointId: item.deliveryWaypointId },
        });

        if (item.segments.length === 0) {
          continue;
        }

        await tx.waypointToZone.createMany({
          data: item.segments.map((segment) => ({
            waypointId: item.deliveryWaypointId,
            zoneId: segment.inside ? zoneIds.inside : zoneIds.outside,
            distance: Math.round(segment.distanceMeters),
            path: segment.points as Prisma.InputJsonValue,
          })),
        });
      }

      await tx.route.update({
        where: { id: routeId },
        data: {
          paymentAmount: paymentComponents.totalPrice,
          paymentComponents,
          estimatedTime:
            this.tariffsService.estimatedTimeSeconds(paymentComponents),
        },
      });
    });

    return paymentComponents;
  }

  private async recalculateDeliveryWindowOnly(params: {
    routeId: number;
    delivery: DraftWaypoint;
    existingComponents: RoutePaymentComponents;
  }): Promise<RoutePaymentComponents> {
    const { routeId, delivery, existingComponents } = params;

    const paymentComponents = this.tariffsService.upsertWindow(
      existingComponents,
      this.tariffsService.calculateWindowPrice({
        deliveryWaypointId: delivery.id,
        arrivalStart: delivery.arrivalStart,
        arrivalEnd: delivery.arrivalEnd,
      }),
    );

    await this.persistPayment(routeId, paymentComponents);
    return paymentComponents;
  }

  private async persistPayment(
    routeId: number,
    paymentComponents: RoutePaymentComponents,
  ) {
    await this.prisma.route.update({
      where: { id: routeId },
      data: {
        paymentAmount: paymentComponents.totalPrice,
        paymentComponents,
        estimatedTime:
          this.tariffsService.estimatedTimeSeconds(paymentComponents),
      },
    });
  }

  private async loadDeliveryIdsByDeliveryWaypoints(
    deliveryWaypointIds: number[],
  ): Promise<Map<number, number[]>> {
    if (deliveryWaypointIds.length === 0) {
      return new Map();
    }

    const links = await this.prisma.deliveryOnWaypoint.findMany({
      where: { waypointId: { in: deliveryWaypointIds } },
      select: { waypointId: true, deliveryId: true },
    });

    const map = new Map<number, number[]>();
    for (const link of links) {
      const list = map.get(link.waypointId) ?? [];
      list.push(link.deliveryId);
      map.set(link.waypointId, list);
    }

    return map;
  }

  private mutationResult(
    id: number,
    paymentComponents: RoutePaymentComponents,
  ): DraftMutationResult {
    return {
      id,
      paymentAmount: paymentComponents.totalPrice,
      estimatedTime: this.tariffsService.estimatedTimeSeconds(paymentComponents),
      paymentComponents,
    };
  }

  private pickupsOf(route: DraftRouteRecord): DraftWaypoint[] {
    return route.waypoints.filter(
      (waypoint) => waypoint.waypointType === WaypointType.PICKUP,
    );
  }

  private deliveriesOf(route: DraftRouteRecord): DraftWaypoint[] {
    return route.waypoints.filter(
      (waypoint) => waypoint.waypointType === WaypointType.DELIVERY,
    );
  }

  private requirePickup(route: DraftRouteRecord): DraftWaypoint {
    const pickups = this.pickupsOf(route);
    if (pickups.length === 0) {
      throw new DraftPickupRequiredError(route.id);
    }
    return pickups[0];
  }

  private toDraftWaypoint(waypoint: {
    id: number;
    waypointType: WaypointType | null;
    address: string;
    phone: string | null;
    latitude: number;
    longitude: number;
    entrance: string | null;
    floor: string | null;
    apartment: string | null;
    comment: string | null;
    arrivalStart: Date | null;
    arrivalEnd: Date | null;
    actualArrivalTime?: Date | null;
  }): DraftWaypoint {
    return {
      id: waypoint.id,
      waypointType: waypoint.waypointType,
      address: waypoint.address,
      phone: waypoint.phone,
      latitude: waypoint.latitude,
      longitude: waypoint.longitude,
      entrance: waypoint.entrance,
      floor: waypoint.floor,
      apartment: waypoint.apartment,
      comment: waypoint.comment,
      arrivalStart: waypoint.arrivalStart,
      arrivalEnd: waypoint.arrivalEnd,
      actualArrivalTime: waypoint.actualArrivalTime ?? null,
    };
  }

  private coordsChanged(
    waypoint: DraftWaypoint,
    dto: UpdateDraftWaypointDto,
  ): boolean {
    return (
      (dto.latitude !== undefined && dto.latitude !== waypoint.latitude) ||
      (dto.longitude !== undefined && dto.longitude !== waypoint.longitude)
    );
  }

  private windowChanged(
    waypoint: DraftWaypoint,
    dto: UpdateDraftWaypointDto,
  ): boolean {
    return (
      (dto.arrivalStart !== undefined &&
        !this.sameDate(dto.arrivalStart, waypoint.arrivalStart)) ||
      (dto.arrivalEnd !== undefined &&
        !this.sameDate(dto.arrivalEnd, waypoint.arrivalEnd))
    );
  }

  private sameDate(left: Date | null | undefined, right: Date | null): boolean {
    if (left == null && right == null) {
      return true;
    }
    if (left == null || right == null) {
      return false;
    }
    return left.getTime() === right.getTime();
  }

  private async getEditableDraft(
    routeId: number,
    user: PublicUser,
  ): Promise<DraftRouteRecord> {
    const route = await this.prisma.route.findFirst({
      where: this.routeAccessWhere(routeId, user),
      select: {
        id: true,
        customerId: true,
        published: true,
        courierId: true,
        paymentAmount: true,
        estimatedTime: true,
        paymentComponents: true,
        paymentTransactionId: true,
        waypoints: {
          select: {
            id: true,
            waypointType: true,
            address: true,
            phone: true,
            latitude: true,
            longitude: true,
            entrance: true,
            floor: true,
            apartment: true,
            comment: true,
            arrivalStart: true,
            arrivalEnd: true,
            actualArrivalTime: true,
          },
          orderBy: { id: 'asc' },
        },
      },
    });

    if (!route) {
      throw new DraftRouteNotFoundError(routeId);
    }

    if (this.isAdmin(user)) {
      this.assertAdminCanMutateRoute(route);
    } else {
      if (route.published) {
        throw new DraftRouteAlreadyPublishedError(routeId);
      }

      if (route.courierId != null) {
        throw new DraftRouteHasCourierError(routeId);
      }
    }

    const { courierId: _courierId, ...editable } = route;
    return editable;
  }

  private async findRouteForEditor(routeId: number, user: PublicUser) {
    return this.prisma.route.findFirst({
      where: this.routeAccessWhere(routeId, user),
      include: routeInclude,
    });
  }

  private routeAccessWhere(
    routeId: number,
    user: PublicUser,
  ): Prisma.RouteWhereInput {
    if (this.isAdmin(user)) {
      return { id: routeId };
    }

    return {
      id: routeId,
      customerId: this.requireCustomerId(user),
    };
  }

  private isAdmin(user: PublicUser): boolean {
    return user.role === Role.ADMIN;
  }

  private assertAdminCanMutateRoute(
    route: {
      id: number;
      published: boolean;
      courierId: number | null;
      waypoints: Array<{ actualArrivalTime: Date | null }>;
    },
  ): void {
    if (this.isRouteCompleted(route.waypoints)) {
      throw new DraftRouteCompletedError(route.id);
    }

    if (!route.published) {
      if (route.courierId != null) {
        throw new DraftRouteHasCourierError(route.id);
      }
      return;
    }

    if (route.courierId == null) {
      throw new DraftRouteAlreadyPublishedError(route.id);
    }
  }

  private assertAdminCanEditPublishedRoute(route: {
    id: number;
    courierId: number | null;
    waypoints: Array<{ actualArrivalTime: Date | null }>;
  }): void {
    if (route.courierId == null) {
      throw new DraftRouteAlreadyPublishedError(route.id);
    }

    if (this.isRouteCompleted(route.waypoints)) {
      throw new DraftRouteCompletedError(route.id);
    }
  }

  private isRouteCompleted(
    waypoints: Array<{ actualArrivalTime: Date | null }>,
  ): boolean {
    return (
      waypoints.length > 0 &&
      waypoints.every((waypoint) => waypoint.actualArrivalTime != null)
    );
  }

  private async resolvePayerUserId(
    customerId: number,
    user: PublicUser,
  ): Promise<number> {
    if (!this.isAdmin(user)) {
      return user.id;
    }

    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
      select: { userId: true },
    });

    if (!customer) {
      throw new RouteCustomerNotFoundError(customerId);
    }

    return customer.userId;
  }

  private parsePaymentComponents(
    value: Prisma.JsonValue | null,
  ): RoutePaymentComponents {
    if (
      value === null ||
      typeof value !== 'object' ||
      Array.isArray(value) ||
      !('distance' in value) ||
      !('windows' in value)
    ) {
      return emptyPaymentComponents();
    }

    return value as unknown as RoutePaymentComponents;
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

  private requireCustomerId(user: PublicUser): number {
    const customerId = user.customer?.id;
    if (customerId === undefined) {
      throw new CustomerProfileRequiredError();
    }

    return customerId;
  }
}
