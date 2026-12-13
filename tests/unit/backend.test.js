'use strict';

const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
Object.assign(process.env, { AWS_REGION: 'ap-southeast-2', USERS_TABLE: 'Users', RIDES_TABLE: 'Rides',
  REPORTS_TABLE: 'Reports', MODERATOR_EMAIL: 'moderator@example.invalid', WEB_ORIGIN: 'http://localhost:3000' });
const store = require('../../backend/shared/store');
const routes = require('../../backend/shared/routes');
const notify = require('../../backend/shared/notifications');
const { eligible, passenger } = require('../../backend/shared/rides');
const { pickups, pickup } = require('../../backend/shared/kiit');
const { fixtures } = require('../../scripts/seed');
const signup = require('../../backend/handlers/preSignup').handler;
const { verify } = require('../../backend/handlers/campusToken');

test('only signed Google Workspace KIIT and existing verified Cognito sessions pass', async () => {
  const { generateKeyPair, SignJWT } = await import('../../backend/node_modules/jose/dist/webapi/index.js');
  const google = await generateKeyPair('RS256');
  const pool = await generateKeyPair('RS256');
  const keys = { google: google.publicKey, cognito: pool.publicKey };
  const config = { GOOGLE_CLIENT_ID: 'web', POOL_CLIENT_ID: 'pool', POOL_ISSUER: 'https://pool.example' };
  const sign = (changes, key = google.privateKey) => new SignJWT({
    email: 'student@kiit.ac.in', email_verified: true, hd: 'kiit.ac.in', sub: '123',
    iss: 'https://accounts.google.com', aud: 'web', exp: Math.floor(Date.now()/1000)+600, ...changes,
  }).setProtectedHeader({alg:'RS256'}).setIssuedAt().sign(key);
  const check = async (changes, key) => verify(await sign(changes, key), config, keys);
  assert.equal((await check({})).sub, 'google-123');
  for (const changes of [{hd:undefined},{hd:'example.org'},{email_verified:false},
    {email:'student@gmail.com'},{aud:'other'},{exp:1},{iss:'https://fake.invalid'},{azp:'other'}])
    await assert.rejects(check(changes));
  await assert.rejects(check({}, pool.privateKey));
  const existing = { iss:config.POOL_ISSUER, aud:'pool', hd:undefined, token_use:'id' };
  assert.equal((await check(existing, pool.privateKey)).sub, '123');
  await assert.rejects(check({...existing, token_use:'access'}, pool.privateKey));
});
const remind = require('../../backend/handlers/sendReminder').handler;
const user = { userId: 'kiit1', gender: 'woman', campusEmail: 'kiit1@kiit.ac.in', name: 'Test',
  hostel: 'QC-2', phone: '+919000000001', verified: true };
const [ride] = fixtures();
const input = { mode: 'match', destination: ride.destination, departureTime: ride.departureTime,
  luggageCount: 1, pickupPoint: { id: 'C3' } };
const claims = { sub: user.userId, email: user.campusEmail, token_use: 'id', email_verified: 'true' };
let database, geo, schedules, messages, items;

beforeEach(() => {
  database = []; geo = []; schedules = []; messages = []; items = [ride];
  store.db.send = async command => {
    const req = command.input;
    database.push(req);
    if (req.Key) return { Item: req.TableName === 'Users' ? user : items[0] };
    if (req.KeyConditionExpression) return { Items: items };
    return {};
  };
  routes.client.send = async command => {
    const req = command.input;
    geo.push(req);
    if (req.Origins) return { RouteMatrix: [[{ Distance: 800 }]] };
    return { Distance: req.Origin[0] === pickups[1].lng ? 10 : 20, OptimizedWaypoints: req.Waypoints };
  };
  notify.scheduler.send = async command => schedules.push(command.input);
  notify.ses.send = async command => messages.push(command.input);
});

async function api(name, data, auth = claims, resource = '/rides') {
  const response = await require('../../backend/handlers/' + name).handler({
    requestContext: { authorizer: { claims: auth } }, resource, httpMethod: name === 'getRides' ? 'GET' : 'POST',
    queryStringParameters: data, body: JSON.stringify(data),
  });
  return { status: response.statusCode, ...JSON.parse(response.body) };
}

test('KIIT-only signup keeps Cognito verification enabled', async () => {
  const call = email => signup({ request: { userAttributes: { email } } });
  for (const email of ['x@gmail.com', 'x@kiit.ac.in.evil', 'a@b@kiit.ac.in', 'x@sub.kiit.ac.in'])
    await assert.rejects(call(email), /KIIT/);
  assert.equal((await call('123@KIIT.AC.IN')).response.autoVerifyEmail, false);
});

test('unverified or external identities never reach DynamoDB', async () => {
  for (const auth of [{}, { ...claims, email_verified: 'false' }, { ...claims, email: 'x@gmail.com' }])
    assert.equal((await api('getRides', {}, auth)).status, 403);
  assert.equal(database.length, 0);
});

test('profile ignores client-supplied identity', async () => {
  const saved = await api('createOrMatchRide', { ...user, userId: 'other' }, claims, '/profile');
  assert.equal(saved.userId, user.userId);
  assert.equal(database[0].Item.campusEmail, claims.email);
});

test('eight KIIT fixtures have valid stops, IST dates and no off-campus pins', () => {
  const list = fixtures('2030-01-03');
  assert.equal(new Set(list.map(r => r.rideId)).size, 8);
  assert.equal(list[0].departureTime, '2030-01-02T23:45:00.000Z');
  assert.throws(() => pickup({ id: 'C6', lat: 22, lng: 88 }), /200 metres/);
  assert.throws(() => pickup({ id: 'other' }), /KIIT/);
});

test('capacity, duplicates, gender and hostel restrictions', () => {
  assert.ok(eligible(ride, user, 3));
  assert.ok(!eligible(ride, user, 4));
  assert.ok(!eligible({ ...ride, seatsTaken: 3 }, user, 0));
  assert.ok(!eligible(ride, ride.riders[0], 0));
  assert.ok(!eligible(ride, user, 1, { sameHostel: true }));
  assert.ok(!eligible({ ...ride, womenOnly: true }, { ...user, gender: 'man' }, 0));
});

test('match queries inclusive ±30 min, compares routes and records both riders atomically', async () => {
  const result = await api('createOrMatchRide', input);
  assert.equal(result.action, 'joined');
  const bounds = database[1].ExpressionAttributeValues;
  assert.equal(Date.parse(bounds[':start']), Date.parse(input.departureTime) - 1800000);
  assert.equal(Date.parse(bounds[':end'].slice(0, -1)), Date.parse(input.departureTime) + 1800000);
  assert.equal(geo.length, 3);
  assert.equal(geo[1].OptimizeSequencingFor, 'ShortestRoute');
  const writes = database.at(-1).TransactItems;
  assert.equal(writes.length, 3);
  assert.match(writes[0].Put.ConditionExpression, /seatsTaken < maxSeats/);
  assert.equal(writes[0].Put.Item.pickupPoints[0].id, 'C3');
  for (const { Put } of writes.slice(1)) {
    assert.match(Put.ConditionExpression, /attribute_not_exists/);
    assert.equal(Put.Item.passengers.length, 2);
    assert.ok(Put.Item.confirmedAt);
  }
});

test('distant match creates an OPEN ride and schedules the UTC reminder', async () => {
  routes.client.send = async () => ({ RouteMatrix: [[{ Distance: 2501 }]] });
  const result = await api('createOrMatchRide', input);
  assert.equal(result.action, 'created');
  assert.equal(result.ride.status, 'OPEN');
  const due = new Date(Date.parse(input.departureTime) - 1800000).toISOString().slice(0, 19);
  assert.equal(schedules[0].ScheduleExpression, 'at(' + due + ')');
  assert.equal(schedules[0].ActionAfterCompletion, 'DELETE');
});

test('competing seat transaction returns conflict', async () => {
  const send = store.db.send;
  store.db.send = command => {
    if (command.input.TransactItems) throw Object.assign(new Error(), { name: 'TransactionCanceledException',
      CancellationReasons: [{ Code: 'ConditionalCheckFailed' }] });
    return send(command);
  };
  assert.equal((await api('joinRide', { ...input, rideId: ride.rideId })).status, 409);
});

test('board hides identities and exact pins', async () => {
  const result = await api('getRides', { destination: 'BBS' });
  const row = result.groups[0].rides[0];
  assert.equal(row.riders, undefined);
  assert.equal(row.pickupPoints, undefined);
  assert.equal(row.estimatedFareSplitINR, 350);
});

test('trip history queries only the signed-in rider partition', async () => {
  items = [store.writes(ride)[1].Put.Item];
  const result = await api('getRides', { view: 'mine', userId: 'other' });
  assert.equal(database[0].ExpressionAttributeValues[':d'], 'USER#kiit1');
  assert.ok(result.trips[0].passengers[0].whatsapp.startsWith('https://wa.me/'));
});

test('reports require co-ridership and persist before email', async () => {
  const data = { ...input, rideId: ride.rideId, reportedUserId: ride.creatorId, reason: 'Incident' };
  assert.equal((await api('reportUser', data)).status, 403);
  items = [{ ...ride, riders: [...ride.riders, passenger(user, pickups[1], 1)] }];
  assert.equal((await api('reportUser', data)).notification, 'SENT');
  assert.equal(database.at(-2).Item.status, 'OPEN');
  assert.deepEqual(messages[0].Destination.ToAddresses, [process.env.MODERATOR_EMAIL]);
  notify.ses.send = async () => { throw new Error('offline'); };
  assert.equal((await api('reportUser', data)).notification, 'PENDING');
  assert.equal(database.at(-1).Item.notification, 'PENDING');
});

test('reminder skips demos and addresses verified real riders privately', async () => {
  await remind(store.key(ride));
  assert.equal(messages.length, 0);
  items = [{ ...ride, demo: false, riders: [passenger(user, pickups[0], 1)] }];
  await remind(store.key(ride));
  assert.deepEqual(messages[0].Destination.ToAddresses, [user.campusEmail]);
});
