import { Injectable } from '@nestjs/common';
import {
  DELIVERY_WINDOW_PRICE_KOPECKS,
  OUTSIDE_ZONE_EXIT_FEE_KOPECKS,
  OUTSIDE_ZONE_PER_KM_KOPECKS,
} from './tariffs.constants';

export type RoutePaymentWindowComponent = {
  deliveryWaypointId: number;
  windowPrice: number;
  windowMinutes: number | null;
};

export type RoutePaymentDistanceComponent = {
  outsideExitFee: number;
  outsideKm: number;
  outsideKmPrice: number;
  outsideMeters: number;
  /** Суммарное время цепочки в секундах. */
  duration: number;
};

/** Структура `Route.paymentComponents`. */
export type RoutePaymentComponents = {
  totalPrice: number;
  distance: RoutePaymentDistanceComponent;
  /** Ключ: String(deliveryWaypointId). */
  windows: Record<string, RoutePaymentWindowComponent>;
};

export function routePaymentWindowKey(deliveryWaypointId: number): string {
  return String(deliveryWaypointId);
}

export function emptyDistanceComponent(): RoutePaymentDistanceComponent {
  return {
    outsideExitFee: 0,
    outsideKm: 0,
    outsideKmPrice: 0,
    outsideMeters: 0,
    duration: 0,
  };
}

export function emptyPaymentComponents(): RoutePaymentComponents {
  return {
    totalPrice: 0,
    distance: emptyDistanceComponent(),
    windows: {},
  };
}

@Injectable()
export class TariffsService {
  calculateDistancePrice(params: {
    outsideMeters: number;
    duration: number;
  }): RoutePaymentDistanceComponent {
    const outsideMeters = Math.max(0, params.outsideMeters);
    const leavesZoneA = outsideMeters > 0;
    const outsideKm = leavesZoneA ? Math.ceil(outsideMeters / 1000) : 0;
    const outsideExitFee = leavesZoneA ? OUTSIDE_ZONE_EXIT_FEE_KOPECKS : 0;
    const outsideKmPrice = outsideKm * OUTSIDE_ZONE_PER_KM_KOPECKS;

    return {
      outsideExitFee,
      outsideKm,
      outsideKmPrice,
      outsideMeters,
      duration: Math.max(0, params.duration),
    };
  }

  calculateWindowPrice(params: {
    deliveryWaypointId: number;
    arrivalStart?: Date | null;
    arrivalEnd?: Date | null;
  }): RoutePaymentWindowComponent {
    const windowMinutes = this.getWindowMinutes(
      params.arrivalStart,
      params.arrivalEnd,
    );

    return {
      deliveryWaypointId: params.deliveryWaypointId,
      windowPrice: this.getWindowPrice(windowMinutes),
      windowMinutes,
    };
  }

  upsertWindow(
    components: RoutePaymentComponents | null | undefined,
    window: RoutePaymentWindowComponent,
  ): RoutePaymentComponents {
    const next: RoutePaymentComponents = {
      totalPrice: 0,
      distance: components?.distance ?? emptyDistanceComponent(),
      windows: { ...(components?.windows ?? {}) },
    };
    next.windows[routePaymentWindowKey(window.deliveryWaypointId)] = window;
    return this.withTotal(next);
  }

  setDistance(
    components: RoutePaymentComponents | null | undefined,
    distance: RoutePaymentDistanceComponent,
  ): RoutePaymentComponents {
    return this.withTotal({
      totalPrice: 0,
      distance,
      windows: { ...(components?.windows ?? {}) },
    });
  }

  removeWindowByDeliveryWaypointId(
    components: RoutePaymentComponents | null | undefined,
    deliveryWaypointId: number,
  ): RoutePaymentComponents {
    const next: RoutePaymentComponents = {
      totalPrice: 0,
      distance: components?.distance ?? emptyDistanceComponent(),
      windows: { ...(components?.windows ?? {}) },
    };
    delete next.windows[routePaymentWindowKey(deliveryWaypointId)];
    return this.withTotal(next);
  }

  withTotal(components: RoutePaymentComponents): RoutePaymentComponents {
    const windowsTotal = Object.values(components.windows).reduce(
      (sum, window) => sum + window.windowPrice,
      0,
    );
    const distanceTotal =
      components.distance.outsideExitFee + components.distance.outsideKmPrice;

    return {
      ...components,
      totalPrice: windowsTotal + distanceTotal,
    };
  }

  estimatedTimeSeconds(components: RoutePaymentComponents): number {
    return components.distance.duration;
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
