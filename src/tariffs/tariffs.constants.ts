export type WeightTier = {
  price: number;
  displayName: string;
  weightRange: readonly [number, number];
};

export type CourierReturnConst = {
  car: number;
  foot: number;
};

export type BaseTariffSchema = {
  byCar: Record<string, WeightTier>;
  byFoot: Record<string, WeightTier>;
  minDeliveryCommission: number;
  extraDeliveryCommissionPercent: number;
  fastDeliveryConst: number;
  longDistanceConst: number;
  courierReturnConst: CourierReturnConst;
  coefficientsByKilometer: number;
};

export const BASE_TARIFF_SCHEMA = {
  byCar: {
    '1': {
      price: 15,
      displayName: 'От 0 до 5 кг',
      weightRange: [0, 5],
    },
    '2': {
      price: 20,
      displayName: 'От 5 до 10 кг',
      weightRange: [5, 10],
    },
    '3': {
      price: 25,
      displayName: 'От 10 до 15 кг',
      weightRange: [10, 15],
    },
    '4': {
      price: 30,
      displayName: 'От 15 до 20 кг',
      weightRange: [15, 20],
    },
    '5': {
      price: 35,
      displayName: 'От 20 до 25 кг',
      weightRange: [20, 25],
    },
    '6': {
      price: 40,
      displayName: 'От 25 до 30 кг',
      weightRange: [25, 30],
    },
    '7': {
      price: 45,
      displayName: 'От 30 до 50 кг',
      weightRange: [30, 50],
    },
  },
  byFoot: {
    '1': {
      price: 13,
      displayName: 'От 0 до 1 кг',
      weightRange: [0, 1],
    },
    '2': {
      price: 14,
      displayName: 'От 1 до 3 кг',
      weightRange: [1, 3],
    },
    '3': {
      price: 15,
      displayName: 'От 3 до 5 кг',
      weightRange: [3, 5],
    },
  },
  minDeliveryCommission: 5,
  extraDeliveryCommissionPercent: 20,
  fastDeliveryConst: 5,
  longDistanceConst: 5,
  courierReturnConst: {
    car: 15,
    foot: 13,
  },
  coefficientsByKilometer: 1,
} as const satisfies BaseTariffSchema;

/** Цена временного окна DELIVERY-waypoint в копейках. */
export const DELIVERY_WINDOW_PRICE_KOPECKS = {
  /** ≥ 3 часа */
  from3Hours: 1500,
  /** 2:00 – 2:59 */
  from2Hours: 2000,
  /** 1:00 – 1:59 */
  from1Hour: 2500,
  /** ≤ 59 минут / точное время */
  upTo59Minutes: 3000,
} as const;

/** Доплата за выезд из зоны A в Outside (на DELIVERY-waypoint), копейки. */
export const OUTSIDE_ZONE_EXIT_FEE_KOPECKS = 500;

/** Цена 1 км в Outside при выезде из A, копейки. */
export const OUTSIDE_ZONE_PER_KM_KOPECKS = 100;
