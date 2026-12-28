/** Минимальная комиссия сервиса за один DELIVERY-вейпоинт, копейки. */
export const MIN_WAYPOINT_COMMISSION_KOPECKS = 500;

/** Порог стоимости DELIVERY-вейпоинта, выше которого берётся процент, копейки. */
export const WAYPOINT_PRICE_THRESHOLD_KOPECKS = 1500;

/** Доля комиссии с суммы сверх порога и с выезда за зону, проценты. */
export const EXTRA_COMMISSION_PERCENT = 20;

/** Базовое вознаграждение курьера на окладе, копейки. */
export const SALARY_BASE_REWARD_KOPECKS = 500;

/** Шаг цены маршрута для формулы оклада, копейки. */
export const SALARY_PRICE_STEP_KOPECKS = 500;

/** Прибавка вознаграждения на окладе за каждый шаг цены, копейки. */
export const SALARY_REWARD_STEP_KOPECKS = 300;
