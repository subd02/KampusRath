'use strict';

const { GeoRoutesClient, CalculateRouteMatrixCommand, OptimizeWaypointsCommand } = require('@aws-sdk/client-geo-routes');
const { destinations } = require('./kiit');
const client = new GeoRoutesClient({ maxAttempts: 2 });
const position = point => [point.lng, point.lat];
const unique = points => [...new Map(points.map(p => [position(p).join(','), p])).values()];

async function nearby(point, candidates) {
  const targets = unique(candidates.flatMap(r => r.pickupPoints));
  const distances = new Map();
  for (let i = 0; i < targets.length; i += 100) {
    const batch = targets.slice(i, i + 100);
    const result = await client.send(new CalculateRouteMatrixCommand({
      Origins: [{ Position: position(point) }],
      Destinations: batch.map(p => ({ Position: position(p) })),
      RoutingBoundary: { Unbounded: true }, TravelMode: 'Car',
    }));
    batch.forEach((p, j) => {
      const entry = result.RouteMatrix[0][j];
      if (!entry.Error) distances.set(position(p).join(','), entry.Distance);
    });
  }
  return candidates.map(ride => ({
    ride, distance: Math.min(...ride.pickupPoints.map(p => distances.get(position(p).join(',')) ?? Infinity)),
  })).filter(item => item.distance <= 2500).sort((a, b) => a.distance - b.distance).map(item => item.ride);
}

// Try each possible starting pickup. The destination stays fixed.
async function optimize(points, destination) {
  const stops = unique(points);
  if (stops.length === 1) return stops;
  const plans = await Promise.all(stops.map(async origin => {
    const waypoints = stops.filter(p => p !== origin);
    const result = await client.send(new OptimizeWaypointsCommand({
      Origin: position(origin), OriginOptions: { Id: 'start' },
      Destination: destinations[destination].position, DestinationOptions: { Id: 'end' },
      TravelMode: 'Car', OptimizeSequencingFor: 'ShortestRoute',
      Waypoints: waypoints.map((p, i) => ({ Id: 'p' + i, Position: position(p) })),
    }));
    const order = result.OptimizedWaypoints.filter(w => /^p\d+$/.test(w.Id))
      .map(w => waypoints[Number(w.Id.slice(1))]);
    if (result.ImpedingWaypoints?.length || !Number.isFinite(result.Distance)
      || order.includes(undefined) || new Set(order).size !== waypoints.length) return null;
    return { distance: result.Distance, points: [origin, ...order] };
  }));
  const best = plans.filter(Boolean).sort((a, b) => a.distance - b.distance)[0];
  if (!best) throw new Error('No valid pickup sequence');
  return best.points;
}

module.exports = { nearby, optimize, client };
