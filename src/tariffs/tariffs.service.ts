import { Injectable } from '@nestjs/common';
import {
  DELIVERY_WINDOW_PRICE_KOPECKS,
  OUTSIDE_ZONE_EXIT_FEE_KOPECKS,
  OUTSIDE_ZONE_PER_KM_KOPECKS,
} from './tariffs.constants';

export type DeliveryLegPricingInput = {
  pickupWaypointId: number;
  deliveryWaypointId: number;
  arrivalStart?: Date | null;
  arrivalEnd?: Date | null;
  outsideMeters: number;
  /** Оценка времени ноги в секундах. */
  duration?: number;
};

/** Разбивка цены по ноге PICKUP → DELIVERY (в копейках). */
export type RoutePaymentLegComponent = {
  pickupWaypointId: number;
  deliveryWaypointId: number;
  windowPrice: number;
  windowMinutes: number | null;
  outsideExitFee: number;
  outsideKm: number;
  outsideKmPrice: number;
  outsideMeters: number;
  duration: number;
  totalPrice: number;
};

/** Структура `Route.paymentComponents`. Ключ ноги: `${pickupId}-${deliveryId}`. */
export type RoutePaymentComponents = {
  totalPrice: number;
  legs: Record<string, RoutePaymentLegComponent>;
};

export function routePaymentLegKey(
  pickupWaypointId: number,
  deliveryWaypointId: number,
): string {
  return `${pickupWaypointId}-${deliveryWaypointId}`;
}

export function emptyPaymentComponents(): RoutePaymentComponents {
  return { totalPrice: 0, legs: {} };
}

@Injectable()
export class TariffsService {
  calculateDeliveryPrice(
    legs: DeliveryLegPricingInput[],
  ): RoutePaymentComponents {
    const components = emptyPaymentComponents();

    for (const leg of legs) {
      const priced = this.calculateLegPrice(leg);
      components.legs[
        routePaymentLegKey(leg.pickupWaypointId, leg.deliveryWaypointId)
      ] = priced;
    }

    return this.withTotal(components);
  }

  calculateLegPrice(leg: DeliveryLegPricingInput): RoutePaymentLegComponent {
    const windowMinutes = this.getWindowMinutes(
      leg.arrivalStart,
      leg.arrivalEnd,
    );
    const windowPrice = this.getWindowPrice(windowMinutes);

    const outsideMeters = Math.max(0, leg.outsideMeters);
    const leavesZoneA = outsideMeters > 0;
    const outsideKm = leavesZoneA ? Math.ceil(outsideMeters / 1000) : 0;
    const outsideExitFee = leavesZoneA ? OUTSIDE_ZONE_EXIT_FEE_KOPECKS : 0;
    const outsideKmPrice = outsideKm * OUTSIDE_ZONE_PER_KM_KOPECKS;

    return {
      pickupWaypointId: leg.pickupWaypointId,
      deliveryWaypointId: leg.deliveryWaypointId,
      windowPrice,
      windowMinutes,
      outsideExitFee,
      outsideKm,
      outsideKmPrice,
      outsideMeters,
      duration: leg.duration ?? 0,
      totalPrice: windowPrice + outsideExitFee + outsideKmPrice,
    };
  }

  upsertLeg(
    components: RoutePaymentComponents | null | undefined,
    leg: RoutePaymentLegComponent,
  ): RoutePaymentComponents {
    const next: RoutePaymentComponents = {
      totalPrice: 0,
      legs: { ...(components?.legs ?? {}) },
    };
    next.legs[
      routePaymentLegKey(leg.pickupWaypointId, leg.deliveryWaypointId)
    ] = leg;
    return this.withTotal(next);
  }

  replaceLegs(
    components: RoutePaymentComponents | null | undefined,
    legs: RoutePaymentLegComponent[],
  ): RoutePaymentComponents {
    const next: RoutePaymentComponents = {
      totalPrice: 0,
      legs: { ...(components?.legs ?? {}) },
    };

    for (const leg of legs) {
      next.legs[
        routePaymentLegKey(leg.pickupWaypointId, leg.deliveryWaypointId)
      ] = leg;
    }

    return this.withTotal(next);
  }

  removeLegsByDeliveryWaypointId(
    components: RoutePaymentComponents | null | undefined,
    deliveryWaypointId: number,
  ): RoutePaymentComponents {
    const next: RoutePaymentComponents = {
      totalPrice: 0,
      legs: { ...(components?.legs ?? {}) },
    };

    for (const [key, leg] of Object.entries(next.legs)) {
      if (leg.deliveryWaypointId === deliveryWaypointId) {
        delete next.legs[key];
      }
    }

    return this.withTotal(next);
  }

  removeLegsByPickupWaypointId(
    components: RoutePaymentComponents | null | undefined,
    pickupWaypointId: number,
  ): RoutePaymentComponents {
    const next: RoutePaymentComponents = {
      totalPrice: 0,
      legs: { ...(components?.legs ?? {}) },
    };

    for (const [key, leg] of Object.entries(next.legs)) {
      if (leg.pickupWaypointId === pickupWaypointId) {
        delete next.legs[key];
      }
    }

    return this.withTotal(next);
  }

  withTotal(components: RoutePaymentComponents): RoutePaymentComponents {
    const totalPrice = Object.values(components.legs).reduce(
      (sum, leg) => sum + leg.totalPrice,
      0,
    );

    return { ...components, totalPrice };
  }

  estimatedTimeSeconds(components: RoutePaymentComponents): number {
    return Object.values(components.legs).reduce(
      (sum, leg) => sum + leg.duration,
      0,
    );
  }

  private getWindowMinutes(
    arrivalStart?: Date | null,
    arrivalEnd?: Date | null,
  ): number | null {
    if (!arrivalStart || !arrivalEnd) {
      return null;
    }

    const minutes = (arrivalEnd.getTime() - arrivalStart.getTime()) / 60_000;
    return minutes < 0 ? null : minutes;
  }

  private getWindowPrice(windowMinutes: number | null): number {
    if (windowMinutes === null || windowMinutes < 60) {
      return DELIVERY_WINDOW_PRICE_KOPECKS.upTo59Minutes;
    }

    if (windowMinutes < 120) {
      return DELIVERY_WINDOW_PRICE_KOPECKS.from1Hour;
    }

    if (windowMinutes < 180) {
      return DELIVERY_WINDOW_PRICE_KOPECKS.from2Hours;
    }

    return DELIVERY_WINDOW_PRICE_KOPECKS.from3Hours;
  }
}
