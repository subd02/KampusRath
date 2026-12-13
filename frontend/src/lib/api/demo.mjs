import { distance as campusDistance } from '../pickups.mjs';

export const sites = [
  [1, 20.346308, 85.823736],
  [3, 20.353934, 85.816816],
  [6, 20.353378, 85.819387],
  [7, 20.351031, 85.819567],
  [9, 20.353659, 85.811594],
  [12, 20.355526, 85.820692],
  [15, 20.349959, 85.815779],
  [16, 20.362274, 85.822875],
].map(([id, lat, lng]) => ({ id: 'C' + id, label: 'KIIT Campus ' + id, lat, lng }));
export const day = (value) => new Date(new Date(value).getTime() + 19800000).toISOString().slice(0, 10);
export const profile = { userId: 'preview', name: 'Ananya Das', gender: 'woman', hostel: 'QC-2' };
const storageKey = 'kampusrath-preview-v1';
const people = [
  'Aarav Sen',
  'Ishita Rao',
  'Riya Das',
  'Kabir Shah',
  'Aditi Bose',
  'Rohan Patra',
  'Meera Nair',
  'Neha Roy',
];
const fare = (code, n) => Math.ceil((code === 'BBS' ? 350 : 450) / n);

export function initial(now = Date.now()) {
  const rides = [
    ['06:30', 'BBS', 6, 2],
    ['07:15', 'BBI', 3, 3, true],
    ['08:00', 'BBS', 15, 1],
    ['09:45', 'BBI', 12, 2],
    ['12:15', 'BBS', 7, 3],
    ['14:45', 'BBI', 9, 1],
    ['17:30', 'BBS', 1, 2, true],
    ['19:10', 'BBI', 16, 2],
  ].map(([clock, destination, id, n, womenOnly = false], i) => {
    const departureTime = new Date(
      day(now + 86400000 * (i < 5 ? 1 : 2)) + 'T' + clock + ':00+05:30',
    ).toISOString();
    const point = sites.find((p) => p.id === 'C' + id);
    return {
      rideId: 'sample-' + i,
      destination,
      departureTime,
      point,
      pickups: [point.label],
      womenOnly,
      seatsTaken: n,
      maxSeats: 4,
      luggageCount: n,
      maxLuggage: 5,
      estimatedFareSplitINR: fare(destination, n),
      sameHostel: [0, 1, 6].includes(i),
      passengers: Array.from({ length: n }, (_, j) => ({
        name: womenOnly ? ['Ishita Rao', 'Meera Nair', 'Neha Roy'][j] : people[(i + j * 3) % 8],
        userId: 'sample-person-' + i + '-' + j,
      })),
    };
  });
  return { rides, trips: [], reports: [], profile };
}

export function eligible(r, bags, womenOnly, sameHostel) {
  return (
    r.seatsTaken < r.maxSeats &&
    r.luggageCount + bags <= r.maxLuggage &&
    (!womenOnly || r.womenOnly) &&
    (!sameHostel || r.sameHostel)
  );
}
export function match(rides, body, point) {
  const distance = (r) =>
    Math.hypot((point.lat - r.point.lat) * 111200, (point.lng - r.point.lng) * 104300);
  return rides
    .filter(
      (r) =>
        r.destination === body.destination &&
        Date.parse(r.departureTime) > Date.now() &&
        Math.abs(Date.parse(r.departureTime) - Date.parse(body.departureTime)) <= 1800000 &&
        eligible(r, body.luggageCount, body.womenOnly, body.sameHostel) &&
        distance(r) <= 2500,
    )
    .sort((a, b) => distance(a) - distance(b))[0];
}

export function demo(path, body) {
  const data = JSON.parse(localStorage.getItem(storageKey) || 'null') || initial();
  const save = () => localStorage.setItem(storageKey, JSON.stringify(data));
  const q = new URL(path, 'https://preview.invalid').searchParams;
  if (path === '/reports') {
    data.reports.push({ ...body, timestamp: new Date().toISOString() });
    save();
    return { notification: 'LOCAL' };
  }
  if (path === '/profile') {
    data.profile = { ...profile, ...body };
    save();
    return data.profile;
  }
  if (!body) {
    if (q.get('view') === 'mine') return { trips: data.trips };
    if (q.get('view') === 'locations') return { pickups: sites };
    const rides = data.rides.filter(
      (r) =>
        Date.parse(r.departureTime) > Date.now() &&
        eligible(
          r,
          Number(q.get('luggageCount')),
          q.get('womenOnly') === 'true',
          q.get('sameHostel') === 'true',
        ),
    );
    return { profile: data.profile, groups: [{ rides }] };
  }
  const campus = sites.find((s) => s.id === body.pickupPoint?.id);
  if (!campus || !(campusDistance(campus, body.pickupPoint) <= 200))
    throw Error('Choose a pickup within 200 m of a KIIT campus.');
  const point = { ...campus, lat: body.pickupPoint.lat, lng: body.pickupPoint.lng };
  const ride =
    path === '/rides/join'
      ? data.rides.find((r) => r.rideId === body.rideId)
      : body.mode === 'match'
        ? match(data.rides, body, point)
        : null;
  if (path === '/rides/join' && (!ride || !eligible(ride, body.luggageCount)))
    throw Error('This seat is unavailable. Refresh the board.');
  const {
    rideId,
    destination,
    departureTime,
    passengers = [],
  } = ride || { ...body, rideId: crypto.randomUUID() };
  const all = [...passengers, { userId: profile.userId, name: data.profile.name }];
  const trip = {
    rideId,
    destination,
    departureTime,
    passengers: all,
    estimatedFareSplitINR: fare(destination, all.length),
    records: [
      {
        version: 1,
        confirmedAt: new Date().toISOString(),
        pickupPoint: point,
        pickupPoints: ride ? [ride.point, point] : [point],
        passengers: all,
      },
    ],
  };
  data.trips.unshift(trip);
  data.rides = data.rides.filter((r) => r.rideId !== rideId);
  save();
  return { action: ride ? 'joined' : 'created', ride: trip };
}
export function reset() {
  localStorage.removeItem(storageKey);
}
