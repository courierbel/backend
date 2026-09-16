import { createHash } from 'node:crypto';
import { Injectable, OnModuleInit } from '@nestjs/common';
import polyline from '@mapbox/polyline';
import axios from 'axios';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  splitPathByPolygon,
  summarizePathZones,
  type LatLon,
} from './route-zone-geometry';
import {
  DEFAULT_ROUTE_ZONES,
  ROUTE_ZONE_A_GEOJSON,
} from './route-zones.constants';

export const ROUTING_API_BASE_URL = 'https://router.project-osrm.org';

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
      distance: route.distance,
      duration: (route.duration * 1.2) + (waypoints.length - 1) * 60 * 15,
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
