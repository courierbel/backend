import type { RoutePaymentComponents } from '../tariffs/tariffs.service';

export type CourierCompensationKind = 'PERCENT' | 'SALARY';
import {
  EXTRA_COMMISSION_PERCENT,
  MIN_WAYPOINT_COMMISSION_KOPECKS,
  SALARY_BASE_REWARD_KOPECKS,
  SALARY_PRICE_STEP_KOPECKS,
  SALARY_REWARD_STEP_KOPECKS,
  WAYPOINT_PRICE_THRESHOLD_KOPECKS,
} from './courier-reward.constants';

export type CourierRewardRouteInput = {
  paymentAmount: number;
  paymentComponents: RoutePaymentComponents | null;
};

export function calculateCourierRewardKopecks(
  compensationType: CourierCompensationKind,
  route: CourierRewardRouteInput,
): number {
  const routePrice = resolveRoutePriceKopecks(route);

  if (compensationType === 'SALARY') {
    return calculateSalaryRewardKopecks(routePrice);
  }

  return calculatePercentRewardKopecks(routePrice, route.paymentComponents);
}

export function calculateSalaryRewardKopecks(
  routePriceKopecks: number,
): number {
  const reward =
    ((routePriceKopecks - WAYPOINT_PRICE_THRESHOLD_KOPECKS) /
      SALARY_PRICE_STEP_KOPECKS) *
      SALARY_REWARD_STEP_KOPECKS +
    SALARY_BASE_REWARD_KOPECKS;

  return Math.max(0, Math.round(reward));
}

export function calculatePercentRewardKopecks(
  routePriceKopecks: number,
  paymentComponents: RoutePaymentComponents | null,
): number {
  const windows = paymentComponents
    ? Object.values(paymentComponents.windows)
    : [];
  const waypointPrices =
    windows.length > 0
      ? windows.map((window) => window.windowPrice)
      : [routePriceKopecks];

  const extraFromWindows = waypointPrices.reduce(
    (sum, price) => sum + Math.max(0, price - WAYPOINT_PRICE_THRESHOLD_KOPECKS),
    0,
  );
  const outsideZonePrice = paymentComponents
    ? paymentComponents.distance.outsideExitFee +
      paymentComponents.distance.outsideKmPrice
    : 0;

  const commission =
    waypointPrices.length * MIN_WAYPOINT_COMMISSION_KOPECKS +
    percentOf(extraFromWindows) +
    percentOf(outsideZonePrice);

  return Math.max(0, Math.round(routePriceKopecks - commission));
}

function resolveRoutePriceKopecks(route: CourierRewardRouteInput): number {
  if (route.paymentComponents?.totalPrice) {
    return route.paymentComponents.totalPrice;
  }

  return Math.max(0, route.paymentAmount || 0);
}

function percentOf(amountKopecks: number): number {
  return Math.round((amountKopecks * EXTRA_COMMISSION_PERCENT) / 100);
}
