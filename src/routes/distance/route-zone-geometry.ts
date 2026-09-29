import booleanPointInPolygon from '@turf/boolean-point-in-polygon';
import distance from '@turf/distance';
import { lineString, point, polygon } from '@turf/helpers';
import lineIntersect from '@turf/line-intersect';
import type { Feature, Polygon } from 'geojson';

/** [latitude, longitude] — формат @mapbox/polyline.decode */
export type LatLon = readonly [number, number];

/** [longitude, latitude] — GeoJSON */
export type LonLat = readonly [number, number];

export type PathZoneSegment = {
  inside: boolean;
  /** Точки участка в [lon, lat] */
  points: LonLat[];
  distanceMeters: number;
};

export function splitPathByPolygon(
  pathLatLon: readonly LatLon[],
  polygonRingLonLat: readonly LonLat[],
): PathZoneSegment[] {
  if (pathLatLon.length < 2) {
    return [];
  }

  const poly = toTurfPolygon(polygonRingLonLat);
  const path = pathLatLon.map(([lat, lon]) => [lon, lat] as LonLat);

  const rawSegments: PathZoneSegment[] = [];

  for (let i = 0; i < path.length - 1; i++) {
    const start = path[i];
    const end = path[i + 1];
    rawSegments.push(...splitEdgeByPolygon(start, end, poly));
  }

  return mergeAdjacentSegments(rawSegments);
}

export function summarizePathZones(segments: readonly PathZoneSegment[]) {
  let insideMeters = 0;
  let outsideMeters = 0;

  for (const segment of segments) {
    if (segment.inside) {
      insideMeters += segment.distanceMeters;
    } else {
      outsideMeters += segment.distanceMeters;
    }
  }

  return {
    insideMeters,
    outsideMeters,
    totalMeters: insideMeters + outsideMeters,
    segments,
  };
}

function toTurfPolygon(ring: readonly LonLat[]): Feature<Polygon> {
  const closed =
    ring.length > 0 &&
    (ring[0][0] !== ring[ring.length - 1][0] ||
      ring[0][1] !== ring[ring.length - 1][1])
      ? [...ring, ring[0]]
      : [...ring];

  return polygon([closed.map(([lon, lat]) => [lon, lat])]);
}

function splitEdgeByPolygon(
  start: LonLat,
  end: LonLat,
  poly: Feature<Polygon>,
): PathZoneSegment[] {
  const crossings = findCrossings(start, end, poly);
  const ordered = uniqueOrderedPoints(start, end, crossings);

  const parts: PathZoneSegment[] = [];

  for (let i = 0; i < ordered.length - 1; i++) {
    const a = ordered[i];
    const b = ordered[i + 1];
    const mid: LonLat = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const inside = booleanPointInPolygon(point([mid[0], mid[1]]), poly);
    const distanceMeters = distance(
      point([a[0], a[1]]),
      point([b[0], b[1]]),
      { units: 'meters' },
    );

    if (distanceMeters === 0) {
      continue;
    }

    parts.push({
      inside,
      points: [a, b],
      distanceMeters,
    });
  }

  return parts;
}

function findCrossings(
  start: LonLat,
  end: LonLat,
  poly: Feature<Polygon>,
): LonLat[] {
  const hits = lineIntersect(
    lineString([
      [start[0], start[1]],
      [end[0], end[1]],
    ]),
    poly,
  );

  return hits.features.map((feature) => {
    const [lon, lat] = feature.geometry.coordinates;
    return [lon, lat] as LonLat;
  });
}

function uniqueOrderedPoints(
  start: LonLat,
  end: LonLat,
  crossings: readonly LonLat[],
): LonLat[] {
  const withDistance = crossings
    .map((crossing) => ({
      point: crossing,
      d: distance(
        point([start[0], start[1]]),
        point([crossing[0], crossing[1]]),
        { units: 'meters' },
      ),
    }))
    .sort((a, b) => a.d - b.d);

  const points: LonLat[] = [start];

  for (const { point: crossing } of withDistance) {
    const last = points[points.length - 1];
    if (!samePoint(last, crossing)) {
      points.push(crossing);
    }
  }

  if (!samePoint(points[points.length - 1], end)) {
    points.push(end);
  }

  return points;
}

function samePoint(a: LonLat, b: LonLat, epsilon = 1e-10): boolean {
  return Math.abs(a[0] - b[0]) < epsilon && Math.abs(a[1] - b[1]) < epsilon;
}

function mergeAdjacentSegments(
  segments: readonly PathZoneSegment[],
): PathZoneSegment[] {
  if (segments.length === 0) {
    return [];
  }

  const merged: PathZoneSegment[] = [
    {
      inside: segments[0].inside,
      points: [...segments[0].points],
      distanceMeters: segments[0].distanceMeters,
    },
  ];

  for (let i = 1; i < segments.length; i++) {
    const current = segments[i];
    const last = merged[merged.length - 1];

    if (current.inside === last.inside) {
      last.points.push(...current.points.slice(1));
      last.distanceMeters += current.distanceMeters;
    } else {
      merged.push({
        inside: current.inside,
        points: [...current.points],
        distanceMeters: current.distanceMeters,
      });
    }
  }

  return merged;
}
