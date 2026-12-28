import type { RoutePaymentComponents } from '../tariffs/tariffs.service';
import { calculateCourierRewardKopecks } from './courier-reward.calculate';

function components(params: {
  windows: number[];
  outsideExitFee?: number;
  outsideKmPrice?: number;
}): RoutePaymentComponents {
  const windows = Object.fromEntries(
    params.windows.map((windowPrice, index) => [
      String(index + 1),
      {
        deliveryWaypointId: index + 1,
        windowPrice,
        windowMinutes: 180,
      },
    ]),
  );
  const outsideExitFee = params.outsideExitFee ?? 0;
  const outsideKmPrice = params.outsideKmPrice ?? 0;

  return {
    totalPrice:
      params.windows.reduce((sum, price) => sum + price, 0) +
      outsideExitFee +
      outsideKmPrice,
    distance: {
      outsideExitFee,
      outsideKm: outsideKmPrice > 0 ? outsideKmPrice / 100 : 0,
      outsideKmPrice,
      outsideMeters: 0,
      duration: 1,
    },
    windows,
  };
}

describe('calculateCourierRewardKopecks', () => {
  it('пример 1: процент, 15 BYN → курьеру 10 BYN', () => {
    const paymentComponents = components({ windows: [1500] });

    expect(
      calculateCourierRewardKopecks('PERCENT', {
        paymentAmount: 1500,
        paymentComponents,
      }),
    ).toBe(1000);
  });

  it('пример 2: процент, срочная 30 BYN → курьеру 22 BYN', () => {
    const paymentComponents = components({ windows: [3000] });

    expect(
      calculateCourierRewardKopecks('PERCENT', {
        paymentAmount: 3000,
        paymentComponents,
      }),
    ).toBe(2200);
  });

  it('пример 3: процент, 20 BYN + МКАД 5 + 7 км → курьеру 23.60 BYN', () => {
    const paymentComponents = components({
      windows: [2000],
      outsideExitFee: 500,
      outsideKmPrice: 700,
    });

    expect(
      calculateCourierRewardKopecks('PERCENT', {
        paymentAmount: 3200,
        paymentComponents,
      }),
    ).toBe(2360);
  });

  it('пример 4: процент, две доставки и МКАД → курьеру 33.60 BYN', () => {
    const paymentComponents = components({
      windows: [2000, 1500],
      outsideExitFee: 500,
      outsideKmPrice: 700,
    });

    expect(
      calculateCourierRewardKopecks('PERCENT', {
        paymentAmount: 4700,
        paymentComponents,
      }),
    ).toBe(3360);
  });

  it('оклад: считает ((route_price - 15) / 5 * 3 + 5)', () => {
    expect(
      calculateCourierRewardKopecks('SALARY', {
        paymentAmount: 1500,
        paymentComponents: components({ windows: [1500] }),
      }),
    ).toBe(500);

    expect(
      calculateCourierRewardKopecks('SALARY', {
        paymentAmount: 3200,
        paymentComponents: components({
          windows: [2000],
          outsideExitFee: 500,
          outsideKmPrice: 700,
        }),
      }),
    ).toBe(1520);

    expect(
      calculateCourierRewardKopecks('SALARY', {
        paymentAmount: 4700,
        paymentComponents: components({
          windows: [2000, 1500],
          outsideExitFee: 500,
          outsideKmPrice: 700,
        }),
      }),
    ).toBe(2420);
  });
});
