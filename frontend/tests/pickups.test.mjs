import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nearestPickup, mapLink } from '../src/lib/pickups.mjs';
import { sites } from '../src/lib/api/demo.mjs';

test('all campus centres resolve to the correct site and preserve precise coordinates', () => {
  for (const site of sites) {
    const position = { lat: site.lat + 0.00001, lng: site.lng };
    const result = nearestPickup(sites,position);
    assert.deepEqual(result, { ...site, ...position });
    assert.equal(new URL(mapLink(result)).searchParams.get('query'), position.lat + ',' + position.lng);
  }
});

test('pins must be finite and inside the campus boundary', () => {
  const site = sites[0];
  const north = metres => ({ ...site, lat: site.lat + metres / 111200 });
  assert.equal(nearestPickup([site],north(199.99)).id, site.id);
  assert.equal(nearestPickup([site],north(200.01)),null);
  assert.equal(nearestPickup(sites,{lng:NaN,lat:20}),null);
  assert.equal(nearestPickup(sites,{lng:85.81606,lat:20.2545}),null);
});
