import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initial, day, match, sites, eligible, demo, reset } from '../src/lib/api/demo.mjs';

test('All eight KIIT samples use the next two days in India', () => {
  const time = Date.parse('2026-12-13T20:00Z');
  const { rides } = initial(time);
  assert.equal(rides.length, 8);
  assert.deepEqual([...new Set(rides.map((r) => day(r.departureTime)))], ['2026-12-15', '2026-12-16']);
  assert.equal(new Set(rides.map((r) => r.point.id)).size, 8);
});

test('Sample matcher respects destination, hostel, women-only, capacity and time limits', () => {
  const {
    rides: [r],
  } = initial();
  const request = { destination: r.destination, luggageCount: 1, sameHostel: true };
  for (const offset of [-31, -30, 0, 30, 31]) {
    request.departureTime = new Date(Date.parse(r.departureTime) + offset * 60000).toISOString();
    assert.equal(match([r], request, r.point), Math.abs(offset) > 30 ? undefined : r);
  }
  assert.equal(eligible(r, 4, false, false), false);
  assert.equal(eligible(r, 0, true, false), false);
  assert.equal(eligible({ ...r, sameHostel: false }, 1, false, true), false);
  assert.equal(match([r], { ...r, destination: 'BBI' }, r.point), undefined);
});
test('Sample reservations, reports and reset are browser-only', () => {
  const local = new Map();
  globalThis.localStorage = {
    getItem: (k) => local.get(k),
    setItem: (k, v) => local.set(k, v),
    removeItem: (k) => local.delete(k),
  };
  const first = demo('/rides').groups[0].rides[0];
  demo('/rides/join', { rideId: first.rideId, pickupPoint: sites[0], luggageCount: 1 });
  assert.equal(demo('/rides').groups[0].rides.length, 7);
  assert.equal(demo('/rides?view=mine').trips[0].records[0].pickupPoint.id, sites[0].id);
  assert.equal(demo('/reports', { reason: 'Sample' }).notification, 'LOCAL');
  reset();
  assert.equal(local.size, 0);
});
