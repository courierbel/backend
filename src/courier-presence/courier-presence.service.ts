import { Injectable } from '@nestjs/common';
import { CourierRewardService } from '../courier-reward/courier-reward.service';
import { CourierTrackingService } from '../courier-tracking/courier-tracking.service';
import {
  CourierCompensationType,
  CourierPresence,
  CourierShiftStatus,
  CourierViehicleType,
  Prisma,
} from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  CourierNotFoundError,
  CourierPresenceNotFoundError,
  CourierProfileRequiredError,
} from './courier-presence.errors';
import type { ListOwnShiftsQueryDto } from './dto/list-own-shifts-query.dto';

/** Courier is considered online if heartbeat was within this window. */
export const COURIER_ONLINE_TTL_MS = 90_000;

export type CourierPresenceView = {
  id: number;
  courierId: number;
  shiftStatus: CourierShiftStatus;
  vehicleType: CourierViehicleType;
  lastSeenAt: Date | null;
  isOnline: boolean;
};

export type CourierShiftView = {
  id: number;
  courierId: number;
  startAt: Date;
  /** null — смена ещё открыта */
  endAt: Date | null;
};

export type CourierShiftHistoryItem = CourierShiftView & {
  routesCount: number;
  incomeKopecks: number;
};

export type PaginatedCourierShifts = {
  currentShift: CourierShiftHistoryItem | null;
  items: CourierShiftHistoryItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

type CompletedRouteForShiftStats = {
  paymentAmount: number;
  paymentComponents: Prisma.JsonValue | null;
  rewardTransaction: { amount: number } | null;
  waypoints: { actualArrivalTime: Date | null }[];
};

const presenceSelect = {
  id: true,
  courierId: true,
  shiftStatus: true,
  lastSeenAt: true,
  vehicleType: true,
} as const satisfies Prisma.CourierPresenceSelect;

const shiftSelect = {
  id: true,
  courierId: true,
  startAt: true,
  endAt: true,
} as const satisfies Prisma.CourierShiftSelect;

function isOnShift(status: CourierShiftStatus): boolean {
  return (
    status === CourierShiftStatus.ONLINE || status === CourierShiftStatus.BREAK
  );
}

@Injectable()
export class CourierPresenceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly courierTrackingService: CourierTrackingService,
    private readonly courierRewardService: CourierRewardService,
  ) {}

  async updateOwnShiftStatus(
    courierId: number | undefined,
    shiftStatus: CourierShiftStatus,
  ): Promise<CourierPresenceView> {
    if (courierId === undefined) {
      throw new CourierProfileRequiredError();
    }

    return this.updateShiftStatus(courierId, shiftStatus);
  }

  async updateOwnVehicleType(
    courierId: number | undefined,
    vehicleType: CourierViehicleType,
  ): Promise<CourierPresenceView> {
    if (courierId === undefined) {
      throw new CourierProfileRequiredError();
    }

    return this.updateVehicleType(courierId, vehicleType);
  }

  async updateShiftStatus(
    courierId: number,
    shiftStatus: CourierShiftStatus,
  ): Promise<CourierPresenceView> {
    await this.ensureCourierExists(courierId);

    try {
      const presence = await this.prisma.$transaction(async (tx) => {
        const current = await tx.courierPresence.findUnique({
          where: { courierId },
          select: presenceSelect,
        });

        if (!current) {
          throw new CourierPresenceNotFoundError(courierId);
        }

        await this.syncCourierShift(
          tx,
          courierId,
          current.shiftStatus,
          shiftStatus,
        );

        return tx.courierPresence.update({
          where: { courierId },
          data: { shiftStatus },
          select: presenceSelect,
        });
      });

      if (
        shiftStatus === CourierShiftStatus.BREAK ||
        shiftStatus === CourierShiftStatus.OFFLINE
      ) {
        this.courierTrackingService.clearLocation(courierId);
      }

      return this.toView(presence);
    } catch (error) {
      if (error instanceof CourierPresenceNotFoundError) {
        throw error;
      }

      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new CourierPresenceNotFoundError(courierId);
      }

      throw error;
    }
  }

  async updateVehicleType(
    courierId: number,
    vehicleType: CourierViehicleType,
  ): Promise<CourierPresenceView> {
    await this.ensureCourierExists(courierId);

    try {
      const presence = await this.prisma.courierPresence.update({
        where: { courierId },
        data: { vehicleType },
        select: presenceSelect,
      });

      return this.toView(presence);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new CourierPresenceNotFoundError(courierId);
      }

      throw error;
    }
  }

  async heartbeat(courierId: number | undefined): Promise<void> {
    if (courierId === undefined) {
      throw new CourierProfileRequiredError();
    }

    try {
      await this.prisma.courierPresence.update({
        where: { courierId },
        data: { lastSeenAt: new Date() },
        select: presenceSelect,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new CourierPresenceNotFoundError(courierId);
      }

      throw error;
    }
  }

  async getPresences(): Promise<CourierPresenceView[]> {
    const presences = await this.prisma.courierPresence.findMany({
      where: {
        shiftStatus: {
          in: [CourierShiftStatus.ONLINE, CourierShiftStatus.BREAK],
        },
      },
      select: presenceSelect,
    });

    return presences.map((p) => this.toView(p));
  }

  /** История смен текущего курьера (новые сверху). */
  async getOwnShifts(
    courierId: number | undefined,
  ): Promise<CourierShiftView[]> {
    if (courierId === undefined) {
      throw new CourierProfileRequiredError();
    }

    return this.getShifts(courierId);
  }

  async getShifts(courierId: number): Promise<CourierShiftView[]> {
    await this.ensureCourierExists(courierId);

    return this.prisma.courierShift.findMany({
      where: { courierId },
      select: shiftSelect,
      orderBy: { startAt: 'desc' },
    });
  }

  /**
   * Пагинированная история смен: текущая отдельно, закрытые в `items`.
   */
  async getOwnShiftsPaginated(
    courierId: number | undefined,
    query: ListOwnShiftsQueryDto,
  ): Promise<PaginatedCourierShifts> {
    if (courierId === undefined) {
      throw new CourierProfileRequiredError();
    }

    await this.ensureCourierExists(courierId);

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const overlapWhere = this.buildShiftOverlapWhere(query.from, query.to);

    const closedWhere: Prisma.CourierShiftWhereInput = {
      courierId,
      endAt: { not: null },
      ...overlapWhere,
    };

    const [currentShiftRow, closedShifts, total] = await Promise.all([
      this.prisma.courierShift.findFirst({
        where: {
          courierId,
          endAt: null,
          ...overlapWhere,
        },
        select: shiftSelect,
        orderBy: { startAt: 'desc' },
      }),
      this.prisma.courierShift.findMany({
        where: closedWhere,
        select: shiftSelect,
        orderBy: { startAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.courierShift.count({ where: closedWhere }),
    ]);

    const shiftsForStats = currentShiftRow
      ? [currentShiftRow, ...closedShifts]
      : closedShifts;
    const statsByShiftId = await this.buildShiftStats(courierId, shiftsForStats);

    return {
      currentShift: currentShiftRow
        ? this.toHistoryItem(currentShiftRow, statsByShiftId)
        : null,
      items: closedShifts.map((shift) =>
        this.toHistoryItem(shift, statsByShiftId),
      ),
      total,
      page,
      limit,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    };
  }

  /**
   * OFFLINE → ONLINE/BREAK: открыть CourierShift (startAt=now, endAt=null),
   * если ещё нет открытой смены.
   * ONLINE/BREAK → OFFLINE: закрыть все открытые смены (endAt=now).
   * ONLINE ↔ BREAK: смену не трогаем.
   */
  private async syncCourierShift(
    tx: Prisma.TransactionClient,
    courierId: number,
    previous: CourierShiftStatus,
    next: CourierShiftStatus,
  ): Promise<void> {
    const wasOnShift = isOnShift(previous);
    const willBeOnShift = isOnShift(next);
    const now = new Date();

    if (!wasOnShift && willBeOnShift) {
      const openShift = await tx.courierShift.findFirst({
        where: { courierId, endAt: null },
        select: { id: true },
      });

      if (!openShift) {
        await tx.courierShift.create({
          data: {
            courierId,
            startAt: now,
          },
        });
      }

      return;
    }

    if (wasOnShift && !willBeOnShift) {
      await tx.courierShift.updateMany({
        where: { courierId, endAt: null },
        data: { endAt: now },
      });
    }
  }

  private buildShiftOverlapWhere(
    from?: Date,
    to?: Date,
  ): Prisma.CourierShiftWhereInput {
    const and: Prisma.CourierShiftWhereInput[] = [];

    if (to !== undefined) {
      and.push({ startAt: { lte: to } });
    }

    if (from !== undefined) {
      and.push({
        OR: [{ endAt: null }, { endAt: { gte: from } }],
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

  private async buildShiftStats(
    courierId: number,
    shifts: CourierShiftView[],
  ): Promise<Map<number, { routesCount: number; incomeKopecks: number }>> {
    const stats = new Map<number, { routesCount: number; incomeKopecks: number }>();

    if (shifts.length === 0) {
      return stats;
    }

    const [courier, completedRoutes, inProgressCount] = await Promise.all([
      this.prisma.courier.findUnique({
        where: { id: courierId },
        select: { compensationType: true },
      }),
      this.prisma.route.findMany({
        where: {
          courierId,
          published: true,
          waypoints: { some: {} },
          NOT: {
            waypoints: {
              some: { actualArrivalTime: null },
            },
          },
        },
        select: {
          paymentAmount: true,
          paymentComponents: true,
          rewardTransaction: {
            select: { amount: true },
          },
          waypoints: {
            select: { actualArrivalTime: true },
          },
        },
      }),
      this.prisma.route.count({
        where: {
          courierId,
          published: true,
          waypoints: {
            some: { actualArrivalTime: null },
          },
        },
      }),
    ]);

    const compensationType =
      courier?.compensationType ?? CourierCompensationType.PERCENT;

    for (const shift of shifts) {
      const matched = completedRoutes.filter((route) =>
        this.routeCompletedInShift(route, shift),
      );
      const incomeKopecks = matched.reduce((sum, route) => {
        const amount = this.courierRewardService.resolveAmount(
          compensationType,
          {
            paymentAmount: route.paymentAmount,
            paymentComponents: this.courierRewardService.parsePaymentComponents(
              route.paymentComponents,
            ),
            rewardTransaction: route.rewardTransaction,
          },
        );
        return sum + (amount ?? 0);
      }, 0);
      const routesCount =
        shift.endAt == null ? matched.length + inProgressCount : matched.length;

      stats.set(shift.id, { routesCount, incomeKopecks });
    }

    return stats;
  }

  /**
   * Те же правила, что `GET /routes/completed` с courierShiftStartFrom/To:
   * все точки посещены, хотя бы одно прибытие в окне смены,
   * и ни одно прибытие не позже endAt (если смена закрыта).
   */
  private routeCompletedInShift(
    route: CompletedRouteForShiftStats,
    shift: CourierShiftView,
  ): boolean {
    if (route.waypoints.length === 0) {
      return false;
    }

    const arrivals = route.waypoints.map((waypoint) => waypoint.actualArrivalTime);
    if (arrivals.some((value) => value == null)) {
      return false;
    }

    const from = shift.startAt.getTime();
    const to = shift.endAt ? shift.endAt.getTime() : null;
    const times = arrivals.map((value) => value!.getTime());

    const hasInRange = times.some(
      (value) => value >= from && (to == null || value <= to),
    );
    if (!hasInRange) {
      return false;
    }

    if (to != null && times.some((value) => value > to)) {
      return false;
    }

    return true;
  }

  private toHistoryItem(
    shift: CourierShiftView,
    statsByShiftId: Map<number, { routesCount: number; incomeKopecks: number }>,
  ): CourierShiftHistoryItem {
    const stats = statsByShiftId.get(shift.id) ?? {
      routesCount: 0,
      incomeKopecks: 0,
    };

    return {
      ...shift,
      routesCount: stats.routesCount,
      incomeKopecks: stats.incomeKopecks,
    };
  }

  private async ensureCourierExists(courierId: number): Promise<void> {
    const courier = await this.prisma.courier.findUnique({
      where: { id: courierId },
      select: { id: true },
    });

    if (!courier) {
      throw new CourierNotFoundError(courierId);
    }
  }

  private toView(
    presence: Pick<
      CourierPresence,
      'id' | 'courierId' | 'shiftStatus' | 'lastSeenAt' | 'vehicleType'
    >,
  ): CourierPresenceView {
    return {
      id: presence.id,
      courierId: presence.courierId,
      shiftStatus: presence.shiftStatus,
      lastSeenAt: presence.lastSeenAt,
      isOnline: this.isOnline(presence.lastSeenAt),
      vehicleType: presence.vehicleType,
    };
  }

  private isOnline(lastSeenAt: Date | null): boolean {
    if (!lastSeenAt) {
      return false;
    }

    return Date.now() - lastSeenAt.getTime() <= COURIER_ONLINE_TTL_MS;
  }
}
