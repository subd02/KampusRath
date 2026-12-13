'use strict';

const { api } = require('../shared/http');
const { check, destination, destinations, pickups, time } = require('../shared/kiit');
const { summary, eligible, bags } = require('../shared/rides');
const store = require('../shared/store');

async function history(identity) {
  const records = await store.query('USER#' + identity.userId, '0000', '9999');
  const trips = new Map();
  for (const record of records) {
    const { rideId, route, departureTime } = record;
    if (!trips.has(rideId)) trips.set(rideId, { rideId, destination: route, departureTime, records: [] });
    trips.get(rideId).records.push(record);
  }
  const contacts = new Map();
  for (const trip of trips.values()) {
    trip.records.sort((a, b) => b.version - a.version);
    trip.passengers = await Promise.all(trip.records[0].passengers.map(async person => {
      if (person.userId === identity.userId || Date.parse(trip.departureTime) < Date.now()) return person;
      if (!contacts.has(person.userId)) contacts.set(person.userId, store.get(store.users, { userId: person.userId }));
      const contact = await contacts.get(person.userId);
      return contact?.verified && contact.phone
        ? { ...person, whatsapp: 'https://wa.me/' + contact.phone.slice(1) } : person;
    }));
    trip.estimatedFareSplitINR = Math.ceil(destinations[trip.destination].fare / trip.passengers.length);
  }
  return { trips: [...trips.values()] };
}

exports.handler = api(async (q, identity) => {
  if (q.view === 'mine') return history(identity);
  if (q.view === 'locations') return { pickups, destinations };
  const user = await store.get(store.users, { userId: identity.userId });
  const active = user?.verified && user.campusEmail === identity.campusEmail ? user : null;
  const start = q.from ? time(q.from) : new Date().toISOString();
  const end = q.to ? time(q.to) : new Date(Date.parse(start) + 30 * 86400000).toISOString();
  check(end >= start && Date.parse(end) - Date.parse(start) <= 31 * 86400000, 'Choose up to 31 days.');
  const filters = { womenOnly: q.womenOnly === 'true', sameHostel: q.sameHostel === 'true' };
  const luggage = bags(Number(q.luggageCount ?? 0));
  const codes = q.destination ? [destination(q.destination)] : Object.keys(destinations);
  const groups = await Promise.all(codes.map(async code => {
    const rides = await store.query(code, start, end);
    return { destination: code, label: destinations[code].label,
      rides: rides.filter(r => eligible(r, active || identity, luggage, filters)).map(summary) };
  }));
  return { groups, profile: active };
});
