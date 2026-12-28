import { Injectable } from '@nestjs/common';
import {
  CourierCompensationType,
  Prisma,
  TransactionType,
} from '../generated/prisma/client';
import type { RoutePaymentComponents } from '../tariffs/tariffs.service';
import { TransactionsService } from '../transactions/transactions.service';
import {
  calculateCourierRewardKopecks,
  type CourierRewardRouteInput,
} from './courier-reward.calculate';

export type CourierRewardSource = CourierRewardRouteInput & {
  rewardTransaction?: { amount: number } | null;
};

@Injectable()
export class CourierRewardService {
  constructor(private readonly transactionsService: TransactionsService) {}

  calculate(
    compensationType: CourierCompensationType,
    route: CourierRewardRouteInput,
  ): number {
    return calculateCourierRewardKopecks(compensationType, route);
  }

  /**
   * Если выплата уже прошла — берём сумму транзакции.
   * Иначе считаем на лету по типу курьера и цене маршрута.
   */
  resolveAmount(
    compensationType: CourierCompensationType | null | undefined,
    route: CourierRewardSource,
  ): number | null {
    if (route.rewardTransaction) {
      return route.rewardTransaction.amount;
    }

    if (!compensationType) {
      return null;
    }

    return this.calculate(compensationType, route);
  }

  parsePaymentComponents(
    value: Prisma.JsonValue | null,
  ): RoutePaymentComponents | null {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
      return null;
    }

    return value as unknown as RoutePaymentComponents;
  }

  /**
   * Если все waypoints маршрута посещены и курьер назначен —
   * начисляет вознаграждение один раз и привязывает транзакцию к маршруту.
   */
  async settleIfRouteCompleted(
    tx: Prisma.TransactionClient,
    routeId: number,
  ): Promise<void> {
    await tx.$queryRaw`
      SELECT id
      FROM routes
      WHERE id = ${routeId}
      FOR UPDATE
    `;

    const route = await tx.route.findUnique({
      where: { id: routeId },
      select: {
        id: true,
        paymentAmount: true,
        paymentComponents: true,
        rewardTransactionId: true,
        courier: {
          select: {
            userId: true,
            compensationType: true,
          },
        },
        waypoints: {
          select: { actualArrivalTime: true },
        },
      },
    });

    if (!route?.courier || route.rewardTransactionId != null) {
      return;
    }

    if (
      route.waypoints.length === 0 ||
      route.waypoints.some((waypoint) => waypoint.actualArrivalTime == null)
    ) {
      return;
    }

    const amount = this.calculate(route.courier.compensationType, {
      paymentAmount: route.paymentAmount,
      paymentComponents: this.parsePaymentComponents(route.paymentComponents),
    });

    if (amount <= 0) {
      return;
    }

    const reward = await this.transactionsService.apply(
      route.courier.userId,
      {
        type: TransactionType.REWARD,
        amount,
        description: `Вознаграждение за маршрут #${routeId}`,
      },
      tx,
    );

    await tx.route.update({
      where: { id: routeId },
      data: { rewardTransactionId: reward.id },
    });
  }
}
