import { Injectable } from '@nestjs/common';
import {
  BASE_DELIVERY_PRICE_KOPECKS,
  OUTSIDE_ZONE_PRICE_PER_KM_KOPECKS,
} from './tariffs.constants';

export type DeliveryPriceBreakdown = {
  basePrice: number;
  outsidePrice: number;
  outsideMeters: number;
  outsideKm: number;
  totalPrice: number;
};

@Injectable()
export class TariffsService {
  calculateDeliveryPrice(
    outsideMeters: number,
    waypointsCount: number,
  ): DeliveryPriceBreakdown {
    const basePrice = BASE_DELIVERY_PRICE_KOPECKS * (waypointsCount - 1);
    const outsideKm =
      outsideMeters <= 0 ? 0 : Math.ceil(outsideMeters / 1000);
    const outsidePrice = outsideKm * OUTSIDE_ZONE_PRICE_PER_KM_KOPECKS;

    return {
      basePrice,
      outsidePrice,
      outsideMeters,
      outsideKm,
      totalPrice: basePrice + outsidePrice,
    };
  }
}
