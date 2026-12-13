'use strict';

const campuses = {
  1: [20.346308, 85.823736], 3: [20.353934, 85.816816],
  6: [20.353378, 85.819387], 7: [20.351031, 85.819567],
  9: [20.353659, 85.811594], 12: [20.355526, 85.820692],
  15: [20.349959, 85.815779], 16: [20.362274, 85.822875],
};
const pickups = Object.entries(campuses).map(([id, [lat, lng]]) => ({
  id: 'C' + id, label: 'KIIT Campus ' + id, lat, lng,
}));
const destinations = {
  BBS: { label: 'Bhubaneswar Railway Station (Master Canteen)', position: [85.8423, 20.2656], fare: 350 },
  BBI: { label: 'Biju Patnaik International Airport, Terminal 1', position: [85.81606, 20.2545], fare: 450 },
};

function check(ok, message, status = 400) {
  if (!ok) throw Object.assign(new Error(message), { httpStatus: status });
}

function emailAllowed(email) {
  return typeof email === 'string' && /^[a-z0-9._+-]+@kiit\.ac\.in$/i.test(email)
    && !email.includes('..') && !/\s/.test(email);
}

function pickup(value) {
  const site = pickups.find(p => p.id === value?.id);
  check(site, 'Choose a KIIT campus pickup.');
  if (value.lat === undefined && value.lng === undefined) return site;
  const { lat, lng } = value;
  check(Number.isFinite(lat) && Number.isFinite(lng)
    && Math.hypot((lat - site.lat) * 111200, (lng - site.lng) * 104300) <= 200,
    'Place the pin within 200 metres of the selected KIIT campus.');
  return { ...site, lat, lng };
}

function field(value, max, label) {
  check(typeof value === 'string' && value.trim() && value.length <= max
    && !/[\x00-\x1f]/.test(value), 'Invalid ' + label);
  return value.trim();
}

function time(value) {
  check(typeof value === 'string' && /^\d{4}-\d\d-\d\dT.*(Z|[+-]\d\d:\d\d)$/.test(value)
    && Number.isFinite(Date.parse(value)), 'Include a valid departure time and timezone.');
  return new Date(value).toISOString();
}

function destination(code) {
  check(typeof code === 'string' && Object.hasOwn(destinations, code), 'Select BBS or BBI.');
  return code;
}

function profile(input, identity) {
  const { gender, phone } = input;
  check(['woman', 'man', 'other', 'undisclosed'].includes(gender), 'Invalid gender.');
  check(typeof phone === 'string' && /^\+[1-9]\d{7,14}$/.test(phone), 'Include the phone country code.');
  return { ...identity, name: field(input.name, 70, 'name'), gender, phone,
    hostel: field(input.hostel, 50, 'hostel').toUpperCase(), verified: true };
}

module.exports = { emailAllowed, check, pickups, destinations, pickup, field, profile, time, destination };
