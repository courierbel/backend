import { createHash } from 'node:crypto';
import { Injectable, OnModuleInit } from '@nestjs/common';
import polyline from '@mapbox/polyline';
import axios from 'axios';
import { Prisma, WaypointType } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { RouteDistanceWaypointsRequiredError } from '../routes.errors';
import {
  splitPathByPolygon,
  summarizePathZones,
  type LatLon,
  type PathZoneSegment,
} from './route-zone-geometry';
import {
  DEFAULT_ROUTE_ZONES,
  ROUTE_ZONE_A_GEOJSON,
} from './route-zones.constants';

export const ROUTING_API_BASE_URL = 'https://router.project-osrm.org';

type RoutePoint = {
  latitude: number;
  longitude: number;
  waypointType: WaypointType;
};

export type DeliveryWaypointLeg = {
  pickupWaypointIndex: number;
  deliveryWaypointIndex: number;
  segments: readonly PathZoneSegment[];
  outsideMeters: number;
  /** Оценка времени ноги в секундах (OSRM * 1.2 + 15 мин на DELIVERY). */
  duration: number;
};

export type PickupToDeliveryDistances = {
  duration: number;
  outsideMeters: number;
  legs: DeliveryWaypointLeg[];
};

@Injectable()
export class RouteDistanceService implements OnModuleInit {
  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit() {
    for (const zone of DEFAULT_ROUTE_ZONES) {
      const desiredHash = this.hashGeojson(zone.geojson);
      const existing = await this.prisma.routeZone.findFirst({
        where: { name: zone.name },
        select: { id: true, geojson: true },
      });

      if (!existing) {
        await this.prisma.routeZone.create({
          data: {
            name: zone.name,
            geojson: this.toPrismaGeojson(zone.geojson),
          },
        });
        continue;
      }

      if (this.hashGeojson(existing.geojson) !== desiredHash) {
        await this.prisma.routeZone.update({
          where: { id: existing.id },
          data: {
            geojson: this.toPrismaGeojson(zone.geojson),
          },
        });
      }
    }
  }

  public async fetchRouteGeometry(
    waypoints: { latitude: number; longitude: number }[],
  ) {
    const coordinatePath = waypoints
      .map(({ longitude, latitude }) => `${longitude},${latitude}`)
      .join(';');

    const url = `${ROUTING_API_BASE_URL}/route/v1/driving/${coordinatePath}?overview=full`;
    const response = await axios.get(url);
    const route = response.data.routes[0];
    const points = polyline.decode(route.geometry) as LatLon[];

    return {
      points,
      distance: route.distance as number,
      duration: route.duration as number,
    };
  }

  /**
   * Считает геометрию по цепочке: единственный PICKUP → DELIVERY₁ → … → DELIVERYₙ.
   * Сегменты зон привязываются к destination DELIVERY-waypoint.
   */
  public async calculatePickupToDeliveryDistances(
    waypoints: RoutePoint[],
  ): Promise<PickupToDeliveryDistances> {
    const pickups = waypoints
      .map((waypoint, index) => ({ ...waypoint, index }))
      .filter((waypoint) => waypoint.waypointType === WaypointType.PICKUP);
    const deliveries = waypoints
      .map((waypoint, index) => ({ ...waypoint, index }))
      .filter((waypoint) => waypoint.waypointType === WaypointType.DELIVERY);

    if (pickups.length !== 1 || deliveries.length === 0) {
      throw new RouteDistanceWaypointsRequiredError();
    }

    const pickup = pickups[0];
    const chain = [pickup, ...deliveries];
    const SERVICE_TIME_SECONDS = 60 * 15;

    const legs: DeliveryWaypointLeg[] = [];

    for (let i = 1; i < chain.length; i++) {
      const from = chain[i - 1];
      const to = chain[i];

      const geometry = await this.fetchRouteGeometry([
        {
          latitude: from.latitude,
          longitude: from.longitude,
        },
        {
          latitude: to.latitude,
          longitude: to.longitude,
        },
      ]);
      const zones = this.splitPathByZoneA(geometry.points);
      const duration = geometry.duration * 1.2 + SERVICE_TIME_SECONDS;

      legs.push({
        pickupWaypointIndex: pickup.index,
        deliveryWaypointIndex: to.index,
        segments: zones.segments,
        outsideMeters: zones.outsideMeters,
        duration,
      });
    }

    return {
      duration: legs.reduce((sum, leg) => sum + leg.duration, 0),
      outsideMeters: legs.reduce((sum, leg) => sum + leg.outsideMeters, 0),
      legs,
    };
  }

  /**
   * Разбивает polyline-путь ([lat, lon]) на участки внутри/снаружи зоны A.
   */
  public splitPathByZoneA(pathLatLon: readonly LatLon[]) {
    const segments = splitPathByPolygon(pathLatLon, ROUTE_ZONE_A_GEOJSON);
    return summarizePathZones(segments);
  }

  private hashGeojson(geojson: unknown): string {
    return createHash('sha256')
      .update(JSON.stringify(geojson ?? null))
      .digest('hex');
  }

  private toPrismaGeojson(
    geojson: unknown,
  ): Prisma.InputJsonValue | typeof Prisma.DbNull {
    return geojson === null
      ? Prisma.DbNull
      : (geojson as Prisma.InputJsonValue);
  }
}
