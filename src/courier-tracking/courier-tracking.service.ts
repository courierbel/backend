import { Injectable, Logger } from '@nestjs/common';
import type { PublicUser } from '../users/users.service';
import {
  CourierLocationNotFoundError,
  CourierTrackingProfileRequiredError,
} from './courier-tracking.errors';
import type { CourierLocationPoint } from './courier-tracking.types';
import type { ReportLocationDto } from './dto/report-location.dto';

@Injectable()
export class CourierTrackingService {
  private readonly logger = new Logger(CourierTrackingService.name);
  private readonly locations = new Map<number, CourierLocationPoint>();

  reportLocation(user: PublicUser, dto: ReportLocationDto): void {
    const courierId = user.courier?.id;
    if (courierId == null) {
      throw new CourierTrackingProfileRequiredError();
    }

    const receivedAt = new Date();
    const point: CourierLocationPoint = {
      courierId,
      latitude: dto.latitude,
      longitude: dto.longitude,
      heading: dto.heading,
      speed: dto.speed,
      sentAt: dto.sentAt,
      receivedAt,
    };

    this.locations.set(courierId, point);

    this.logger.log(
      JSON.stringify({
        courierId,
        latitude: point.latitude,
        longitude: point.longitude,
        heading: point.heading,
        speed: point.speed,
        sentAt: point.sentAt.toISOString(),
        receivedAt: point.receivedAt.toISOString(),
      }),
    );
  }

  getLatestLocation(courierId: number): CourierLocationPoint {
    const point = this.locations.get(courierId);
    if (!point) {
      throw new CourierLocationNotFoundError(courierId);
    }
    return point;
  }

  /** Без фильтра — все известные позиции; с фильтром — только указанные id (пропуская отсутствующие). */
  getLatestLocations(courierIds?: number[]): CourierLocationPoint[] {
    if (!courierIds?.length) {
      return [...this.locations.values()];
    }

    const result: CourierLocationPoint[] = [];
    for (const id of courierIds) {
      const point = this.locations.get(id);
      if (point) {
        result.push(point);
      }
    }
    return result;
  }

  /** Позиция или null (для публичного трека, когда курьер ещё не шёл GPS). */
  findLatestLocation(courierId: number): CourierLocationPoint | null {
    return this.locations.get(courierId) ?? null;
  }

  /** Убрать позицию из live-store (например при BREAK / OFFLINE). */
  clearLocation(courierId: number): void {
    this.locations.delete(courierId);
  }
}
