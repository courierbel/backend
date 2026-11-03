import { Injectable } from '@nestjs/common';
import { CourierTrackingService } from '../courier-tracking/courier-tracking.service';
import {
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
