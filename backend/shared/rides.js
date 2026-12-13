'use strict';

const { randomUUID } = require('node:crypto');
const { check, destination, destinations, pickup, time } = require('./kiit');
const store = require('./store');
const routes = require('./routes');
const notifications = require('./notifications');
const HALF_HOUR = 30 * 60000;
const iso = ms => new Date(ms).toISOString();

function bags(count) {
  check(Number.isInteger(count) && count >= 0 && count <= 4, 'Enter 0 to 4 bags.');
  return count;
}

function reference(input) {
  const { rideId } = input;
  check(typeof rideId === 'string' && /^[\w-]{1,64}$/.test(rideId), 'Invalid ride ID.');
  return { rideId, destination: destination(input.destination), departureTime: time(input.departureTime) };
}

function eligible(ride, user, luggage, filters = {}) {
  return ride.status === 'OPEN' && Date.parse(ride.departureTime) > Date.now()
    && ride.seatsTaken < ride.maxSeats && ride.luggageCount + luggage <= ride.maxLuggage
    && (!ride.womenOnly || user.gender === 'woman')
    && (!filters.womenOnly || ride.womenOnly)
    && (!filters.sameHostel || ride.riders.some(r => r.hostel === user.hostel))
    && !ride.riders.some(r => r.userId === user.userId);
}

function summary(r) {
  const { destination, departureTime, rideId, maxSeats, seatsTaken, maxLuggage,
    luggageCount, womenOnly, status, pickupPoints } = r;
  return { destination, departureTime, rideId, maxSeats, seatsTaken, maxLuggage, luggageCount,
    womenOnly, status, pickups: pickupPoints.map(p => p.label), demo: !!r.demo,
    estimatedFareSplitINR: Math.ceil(destinations[destination].fare / seatsTaken) };
}

function passenger(user, pickupPoint, luggageCount) {
  return { userId: user.userId, name: user.name, hostel: user.hostel, pickupPoint, luggageCount };
}

function create(input, first) {
  const maxSeats = input.maxSeats ?? 4;
  const maxLuggage = input.maxLuggage ?? 4;
  check(Number.isInteger(maxSeats) && maxSeats >= 2 && maxSeats <= 6, 'Select 2 to 6 seats.');
  check(Number.isInteger(maxLuggage) && maxLuggage >= first.luggageCount && maxLuggage <= 8,
    'Invalid total luggage capacity.');
  return { destination: destination(input.destination), departureTime: time(input.departureTime),
    rideId: randomUUID(), creatorId: first.userId, riders: [first], pickupPoints: [first.pickupPoint],
    seatsTaken: 1, maxSeats, maxLuggage, luggageCount: first.luggageCount, version: 1,
    womenOnly: input.womenOnly === true, status: 'OPEN' };
}

async function reserve(ride, rider) {
  const pickupPoints = await routes.optimize([...ride.pickupPoints, rider.pickupPoint], ride.destination);
  const seatsTaken = ride.seatsTaken + 1;
  const next = { ...ride, pickupPoints, riders: [...ride.riders, rider], seatsTaken,
    version: ride.version + 1, luggageCount: ride.luggageCount + rider.luggageCount,
    status: seatsTaken === ride.maxSeats ? 'LOCKED' : 'OPEN' };
  check(Date.parse(ride.departureTime) > Date.now(), 'Ride has departed.', 409);
  await store.commit(next, ride);
  return { action: 'joined', ride: summary(next) };
}

async function book(input, user, direct = false) {
  const dest = destination(input.destination);
  const departure = Date.parse(time(input.departureTime));
  check(departure > Date.now(), 'Choose a future departure.');
  const rider = passenger(user, pickup(input.pickupPoint), bags(input.luggageCount));
  if (direct) {
    const ride = await store.get(store.rides, store.key(reference(input)));
    check(ride && eligible(ride, user, rider.luggageCount), 'Ride unavailable or ineligible.', 409);
    return reserve(ride, rider);
  }
  check(['create', 'match'].includes(input.mode), 'Select create or match.');
  for (const option of [input.womenOnly, input.sameHostel]) {
    check(option === undefined || typeof option === 'boolean', 'Expected a boolean filter.');
  }
  check(!input.womenOnly || user.gender === 'woman', 'Women-only ride unavailable.', 403);
  const fresh = create(input, rider);
  if (input.mode === 'match') {
    const candidates = await store.query(dest, iso(departure - HALF_HOUR), iso(departure + HALF_HOUR));
    const available = candidates.filter(r => eligible(r, user, rider.luggageCount, input))
      .sort((a, b) => Math.abs(Date.parse(a.departureTime) - departure)
        - Math.abs(Date.parse(b.departureTime) - departure));
    const nearby = await routes.nearby(rider.pickupPoint, available);
    for (const ride of nearby) {
      try { return await reserve(ride, rider); }
      catch (err) { if (err.httpStatus !== 409) throw err; }
    }
  }
  check(departure > Date.now() + 90000, 'New rides need at least 90 seconds of notice.');
  // A failed schedule cannot leave a confirmed ride without a reminder.
  // An orphaned schedule finds no ride and self-deletes after invocation.
  await notifications.schedule(fresh);
  await store.commit(fresh);
  return { action: 'created', ride: summary(fresh) };
}

module.exports = { book, summary, create, passenger, reference, eligible, bags };
