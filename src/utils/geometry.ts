import type { MapPoint } from '../types';

/** Shortest distance from point p to segment a–b on the schematic map plane. */
export function distanceToSegment(p: MapPoint, a: MapPoint, b: MapPoint): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

export function distanceToPolyline(p: MapPoint, line: MapPoint[]): number {
  if (line.length === 0) return Infinity;
  if (line.length === 1) return Math.hypot(p.x - line[0].x, p.y - line[0].y);
  let min = Infinity;
  for (let i = 0; i < line.length - 1; i++) min = Math.min(min, distanceToSegment(p, line[i], line[i + 1]));
  return min;
}
