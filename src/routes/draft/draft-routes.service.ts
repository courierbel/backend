import { Injectable } from '@nestjs/common';
import { Prisma, WaypointType } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  emptyPaymentComponents,
  routePaymentLegKey,
  RoutePaymentComponents,
  TariffsService,
} from '../../tariffs/tariffs.service';
import type { PublicUser } from '../../users/users.service';
import { RouteDistanceService } from '../distance/route-distance.service';
import type { PathZoneSegment } from '../distance/route-zone-geometry';
import { generatePublicAccessToken } from '../public-access-token';
import { routeInclude, type RouteResponse } from '../routes.constants';
import {
  CustomerProfileRequiredError,
  DraftCannotDeleteLastPickupError,
  DraftDeliveryWaypointRequiredError,
  DraftNotReadyToPublishError,
  DraftNothingToUndoError,
  DraftPickupRequiredError,
  DraftRouteAlreadyPublishedError,
  DraftRouteNotFoundError,
  DraftRouteNotPublishedError,
  DraftWaypointNotFoundError,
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
};

type DraftRouteRecord = {
  id: number;
  customerId: number;
  published: boolean;
  paymentAmount: number;
  estimatedTime: number;
  paymentComponents: Prisma.JsonValue | null;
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
    const customerId = this.requireCustomerId(user);

    const route = await this.prisma.route.findFirst({
      where: {
        id: routeId,
        customerId,
        published: false,
      },
      include: routeInclude,
    });

    if (!route) {
      throw new DraftRouteNotFoundError(routeId);
    }

    return {
      ...route,
      paymentComponents: this.parsePaymentComponents(route.paymentComponents),
    };
  }

  async addPickup(
    routeId: number,
    user: PublicUser,
    dto: CreateDraftPickupWaypointDto,
  ): Promise<DraftMutationResult> {
    const customerId = this.requireCustomerId(user);
    const route = await this.getEditableDraft(routeId, customerId);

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

      paymentComponents = await this.recalculatePickupAgainstDeliveries({
        route,
        pickup,
        deliveries,
        allPickups: [...this.pickupsOf(route), pickup],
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
    const customerId = this.requireCustomerId(user);
    const route = await this.getEditableDraft(routeId, customerId);
    const pickups = this.requirePickups(route);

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

        if (pickups.length > 0) {
          await tx.deliveryOnWaypoint.createMany({
            data: pickups.map((pickup) => ({
              deliveryId: delivery.id,
              waypointId: pickup.id,
            })),
          });
        }

        return {
          deliveryWaypointId: waypoint.id,
          publicAccessToken: waypoint.publicAccessToken!,
        };
      },
    );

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
    };

    const paymentComponents = await this.recalculateDeliveryAgainstPickups({
      route,
      pickups,
      delivery: deliveryWaypoint,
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
    const customerId = this.requireCustomerId(user);
    const route = await this.getEditableDraft(routeId, customerId);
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
      const pickups = this.requirePickups(route);

      if (coordsChanged) {
        paymentComponents = await this.recalculateDeliveryAgainstPickups({
          route,
          pickups,
          delivery: nextWaypoint,
          existingComponents: paymentComponents,
        });
      } else if (windowChanged) {
        paymentComponents = await this.recalculateDeliveryPricesOnly({
          routeId: route.id,
          pickups,
          delivery: nextWaypoint,
          existingComponents: paymentComponents,
        });
      }
    } else if (waypoint.waypointType === WaypointType.PICKUP) {
      const deliveries = this.deliveriesOf(route);
      const allPickups = this.pickupsOf(route).map((item) =>
        item.id === nextWaypoint.id ? nextWaypoint : item,
      );

      if (coordsChanged && deliveries.length > 0) {
        paymentComponents = await this.recalculatePickupAgainstDeliveries({
          route,
          pickup: nextWaypoint,
          deliveries,
          allPickups,
          existingComponents: paymentComponents,
        });
      } else if (windowChanged && deliveries.length > 0) {
        paymentComponents = await this.recalculatePickupPricesOnly({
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
    const customerId = this.requireCustomerId(user);
    const route = await this.getEditableDraft(routeId, customerId);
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
    const customerId = this.requireCustomerId(user);
    const route = await this.getEditableDraft(routeId, customerId);
    const waypoint = route.waypoints.find((item) => item.id === waypointId);

    if (!waypoint) {
      throw new DraftWaypointNotFoundError(routeId, waypointId);
    }

    if (waypoint.waypointType === WaypointType.DELIVERY) {
      return this.deleteDeliveryWaypoint(route, waypoint);
    }

    if (waypoint.waypointType === WaypointType.PICKUP) {
      return this.deletePickupWaypoint(route, waypoint);
    }

    throw new DraftWaypointNotFoundError(routeId, waypointId);
  }

  async undoLastDelivery(
    routeId: number,
    user: PublicUser,
  ): Promise<DraftMutationResult> {
    const customerId = this.requireCustomerId(user);
    const route = await this.getEditableDraft(routeId, customerId);
    const deliveries = this.deliveriesOf(route);

    if (deliveries.length === 0) {
      throw new DraftNothingToUndoError(routeId);
    }

    const last = deliveries[deliveries.length - 1];
    return this.deleteDeliveryWaypoint(route, last);
  }

  async publish(routeId: number, user: PublicUser): Promise<RouteResponse> {
    const customerId = this.requireCustomerId(user);
    const route = await this.getEditableDraft(routeId, customerId);

    const pickups = this.pickupsOf(route);
    const deliveries = this.deliveriesOf(route);

    if (pickups.length === 0 || deliveries.length === 0) {
      throw new DraftNotReadyToPublishError(routeId);
    }

    const paymentComponents = this.parsePaymentComponents(
      route.paymentComponents,
    );

    for (const pickup of pickups) {
      for (const delivery of deliveries) {
        const key = routePaymentLegKey(pickup.id, delivery.id);
        if (!paymentComponents.legs[key]) {
          throw new DraftNotReadyToPublishError(routeId);
        }
      }
    }

    await this.prisma.route.update({
      where: { id: routeId },
      data: {
        published: true,
        paymentAmount: paymentComponents.totalPrice,
        paymentComponents,
        estimatedTime:
          this.tariffsService.estimatedTimeSeconds(paymentComponents),
      },
    });

    const published = await this.prisma.route.findUniqueOrThrow({
      where: { id: routeId },
      include: routeInclude,
    });

    return {
      ...published,
      paymentComponents,
    };
  }

  async unpublish(routeId: number, user: PublicUser): Promise<RouteResponse> {
    const customerId = this.requireCustomerId(user);

    const route = await this.prisma.route.findFirst({
      where: {
        id: routeId,
        customerId,
      },
      include: routeInclude,
    });

    if (!route) {
      throw new DraftRouteNotFoundError(routeId);
    }

    if (!route.published) {
      throw new DraftRouteNotPublishedError(routeId);
    }

    const updated = await this.prisma.route.update({
      where: { id: routeId },
      data: { published: false },
      include: routeInclude,
    });

    return {
      ...updated,
      paymentComponents: this.parsePaymentComponents(updated.paymentComponents),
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
      await tx.waypoint.delete({ where: { id: waypoint.id } });

      if (deliveryIds.length > 0) {
        await tx.delivery.deleteMany({
          where: { id: { in: deliveryIds } },
        });
      }
    });

    const paymentComponents = this.tariffsService.removeLegsByDeliveryWaypointId(
      this.parsePaymentComponents(route.paymentComponents),
      waypoint.id,
    );

    await this.persistPayment(route.id, paymentComponents);

    return this.mutationResult(waypoint.id, paymentComponents);
  }

  private async deletePickupWaypoint(
    route: DraftRouteRecord,
    waypoint: DraftWaypoint,
  ): Promise<DraftMutationResult> {
    const pickups = this.pickupsOf(route);
    const deliveries = this.deliveriesOf(route);

    if (pickups.length === 1 && deliveries.length > 0) {
      throw new DraftCannotDeleteLastPickupError(route.id);
    }

    await this.prisma.waypoint.delete({ where: { id: waypoint.id } });

    let paymentComponents = this.tariffsService.removeLegsByPickupWaypointId(
      this.parsePaymentComponents(route.paymentComponents),
      waypoint.id,
    );

    const remainingPickups = pickups.filter((item) => item.id !== waypoint.id);

    if (deliveries.length > 0 && remainingPickups.length > 0) {
      paymentComponents = await this.rebuildZonesForDeliveries({
        routeId: route.id,
        pickups: remainingPickups,
        deliveries,
        paymentComponents,
      });
    } else {
      await this.persistPayment(route.id, paymentComponents);
    }

    return this.mutationResult(waypoint.id, paymentComponents);
  }

  private async recalculateDeliveryAgainstPickups(params: {
    route: DraftRouteRecord;
    pickups: DraftWaypoint[];
    delivery: DraftWaypoint;
    existingComponents: RoutePaymentComponents;
  }): Promise<RoutePaymentComponents> {
    const { route, pickups, delivery, existingComponents } = params;
    let paymentComponents = existingComponents;
    const mergedSegments: PathZoneSegment[] = [];

    for (const pickup of pickups) {
      const { priced, segments } = await this.priceLeg(pickup, delivery);
      mergedSegments.push(...segments);
      paymentComponents = this.tariffsService.upsertLeg(
        paymentComponents,
        priced,
      );
    }

    await this.persistDeliveryZonesAndPayment({
      routeId: route.id,
      deliveryWaypointId: delivery.id,
      segments: mergedSegments,
      paymentComponents,
    });

    return paymentComponents;
  }

  private async recalculatePickupAgainstDeliveries(params: {
    route: DraftRouteRecord;
    pickup: DraftWaypoint;
    deliveries: DraftWaypoint[];
    allPickups: DraftWaypoint[];
    existingComponents: RoutePaymentComponents;
  }): Promise<RoutePaymentComponents> {
    const { route, pickup, deliveries, allPickups, existingComponents } =
      params;
    let paymentComponents = existingComponents;

    for (const delivery of deliveries) {
      const { priced } = await this.priceLeg(pickup, delivery);
      paymentComponents = this.tariffsService.upsertLeg(
        paymentComponents,
        priced,
      );
    }

    return this.rebuildZonesForDeliveries({
      routeId: route.id,
      pickups: allPickups,
      deliveries,
      paymentComponents,
    });
  }

  private async recalculateDeliveryPricesOnly(params: {
    routeId: number;
    pickups: DraftWaypoint[];
    delivery: DraftWaypoint;
    existingComponents: RoutePaymentComponents;
  }): Promise<RoutePaymentComponents> {
    const { routeId, pickups, delivery, existingComponents } = params;
    let paymentComponents = existingComponents;

    for (const pickup of pickups) {
      const key = routePaymentLegKey(pickup.id, delivery.id);
      const existingLeg = paymentComponents.legs[key];

      paymentComponents = this.tariffsService.upsertLeg(
        paymentComponents,
        this.tariffsService.calculateLegPrice({
          pickupWaypointId: pickup.id,
          deliveryWaypointId: delivery.id,
          arrivalStart: delivery.arrivalStart,
          arrivalEnd: delivery.arrivalEnd,
          outsideMeters: existingLeg?.outsideMeters ?? 0,
          duration: existingLeg?.duration ?? 0,
        }),
      );
    }

    await this.persistPayment(routeId, paymentComponents);
    return paymentComponents;
  }

  private async recalculatePickupPricesOnly(params: {
    routeId: number;
    pickup: DraftWaypoint;
    deliveries: DraftWaypoint[];
    existingComponents: RoutePaymentComponents;
  }): Promise<RoutePaymentComponents> {
    const { routeId, pickup, deliveries, existingComponents } = params;
    let paymentComponents = existingComponents;

    for (const delivery of deliveries) {
      const key = routePaymentLegKey(pickup.id, delivery.id);
      const existingLeg = paymentComponents.legs[key];

      paymentComponents = this.tariffsService.upsertLeg(
        paymentComponents,
        this.tariffsService.calculateLegPrice({
          pickupWaypointId: pickup.id,
          deliveryWaypointId: delivery.id,
          arrivalStart: delivery.arrivalStart,
          arrivalEnd: delivery.arrivalEnd,
          outsideMeters: existingLeg?.outsideMeters ?? 0,
          duration: existingLeg?.duration ?? 0,
        }),
      );
    }

    await this.persistPayment(routeId, paymentComponents);
    return paymentComponents;
  }

  private async rebuildZonesForDeliveries(params: {
    routeId: number;
    pickups: DraftWaypoint[];
    deliveries: DraftWaypoint[];
    paymentComponents: RoutePaymentComponents;
  }): Promise<RoutePaymentComponents> {
    const { routeId, pickups, deliveries, paymentComponents } = params;
    const zoneIds = await this.loadZoneIdsByName();

    const prepared: Array<{
      deliveryWaypointId: number;
      segments: PathZoneSegment[];
    }> = [];

    for (const delivery of deliveries) {
      const mergedSegments: PathZoneSegment[] = [];

      for (const pickup of pickups) {
        const { segments } = await this.priceLeg(pickup, delivery);
        mergedSegments.push(...segments);
      }

      prepared.push({
        deliveryWaypointId: delivery.id,
        segments: mergedSegments,
      });
    }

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

  private async priceLeg(pickup: DraftWaypoint, delivery: DraftWaypoint) {
    const distances =
      await this.routeDistanceService.calculatePickupToDeliveryDistances([
        {
          latitude: pickup.latitude,
          longitude: pickup.longitude,
          waypointType: WaypointType.PICKUP,
        },
        {
          latitude: delivery.latitude,
          longitude: delivery.longitude,
          waypointType: WaypointType.DELIVERY,
        },
      ]);

    const leg = distances.legs[0];

    return {
      segments: leg?.segments ?? [],
      priced: this.tariffsService.calculateLegPrice({
        pickupWaypointId: pickup.id,
        deliveryWaypointId: delivery.id,
        arrivalStart: delivery.arrivalStart,
        arrivalEnd: delivery.arrivalEnd,
        outsideMeters: leg?.outsideMeters ?? 0,
        duration: leg?.duration ?? 0,
      }),
    };
  }

  private async persistDeliveryZonesAndPayment(params: {
    routeId: number;
    deliveryWaypointId: number;
    segments: readonly PathZoneSegment[];
    paymentComponents: RoutePaymentComponents;
  }) {
    const { routeId, deliveryWaypointId, segments, paymentComponents } =
      params;
    const zoneIds = await this.loadZoneIdsByName();

    await this.prisma.$transaction(async (tx) => {
      await tx.waypointToZone.deleteMany({
        where: { waypointId: deliveryWaypointId },
      });

      if (segments.length > 0) {
        await tx.waypointToZone.createMany({
          data: segments.map((segment) => ({
            waypointId: deliveryWaypointId,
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

  private requirePickups(route: DraftRouteRecord): DraftWaypoint[] {
    const pickups = this.pickupsOf(route);
    if (pickups.length === 0) {
      throw new DraftPickupRequiredError(route.id);
    }
    return pickups;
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
    customerId: number,
  ): Promise<DraftRouteRecord> {
    const route = await this.prisma.route.findFirst({
      where: {
        id: routeId,
        customerId,
      },
      select: {
        id: true,
        customerId: true,
        published: true,
        paymentAmount: true,
        estimatedTime: true,
        paymentComponents: true,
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
          },
          orderBy: { id: 'asc' },
        },
      },
    });

    if (!route) {
      throw new DraftRouteNotFoundError(routeId);
    }

    if (route.published) {
      throw new DraftRouteAlreadyPublishedError(routeId);
    }

    return route;
  }

  private parsePaymentComponents(
    value: Prisma.JsonValue | null,
  ): RoutePaymentComponents {
    if (
      value === null ||
      typeof value !== 'object' ||
      Array.isArray(value) ||
      !('legs' in value)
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
