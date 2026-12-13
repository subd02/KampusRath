'use strict';

const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, GetCommand, QueryCommand, PutCommand,
  TransactWriteCommand, UpdateCommand } = require('@aws-sdk/lib-dynamodb');
const { check } = require('./kiit');
const db = DynamoDBDocumentClient.from(new DynamoDBClient({ maxAttempts: 3 }));
const { USERS_TABLE: users, RIDES_TABLE: rides, REPORTS_TABLE: reports } = process.env;
const sk = 'departureTime#rideId';
const key = r => ({ destination: r.destination, [sk]: r.departureTime + '#' + r.rideId });
const timestamp = () => new Date().toISOString();

async function get(TableName, Key) {
  return (await db.send(new GetCommand({ TableName, Key, ConsistentRead: true }))).Item;
}

async function query(destination, start, end) {
  const result = [];
  let cursor;
  do {
    const page = await db.send(new QueryCommand({
      TableName: rides, ConsistentRead: true, ExclusiveStartKey: cursor,
      KeyConditionExpression: '#d = :d AND #s BETWEEN :start AND :end',
      ExpressionAttributeNames: { '#d': 'destination', '#s': sk },
      ExpressionAttributeValues: { ':d': destination, ':start': start, ':end': end + '~' },
    }));
    result.push(...page.Items);
    cursor = page.LastEvaluatedKey;
  } while (cursor);
  return result;
}

async function saveProfile(user) {
  await db.send(new PutCommand({ TableName: users, Item: user,
    ConditionExpression: 'attribute_not_exists(userId) OR (campusEmail = :email AND gender = :gender)',
    ExpressionAttributeValues: { ':email': user.campusEmail, ':gender': user.gender },
  })).catch(err => {
    check(err.name !== 'ConditionalCheckFailedException', 'Profile identity or gender cannot be changed.', 409);
    throw err;
  });
  return user;
}

async function member(identity) {
  const user = await get(users, { userId: identity.userId });
  check(user?.verified && user.campusEmail === identity.campusEmail, 'Complete your KIIT profile first.', 409);
  return user;
}

// The ride and all participant snapshots commit or fail together.
function writes(ride, previous) {
  const insert = Item => ({ Put: { TableName: rides, Item,
    ConditionExpression: 'attribute_not_exists(#s)', ExpressionAttributeNames: { '#s': sk } } });
  const current = insert({ ...ride, ...key(ride) });
  if (previous) {
    current.Put.ConditionExpression = '#v = :v AND #status = :open AND seatsTaken < maxSeats AND luggageCount <= :limit';
    current.Put.ExpressionAttributeNames = { '#v': 'version', '#status': 'status' };
    current.Put.ExpressionAttributeValues = { ':v': previous.version, ':open': 'OPEN',
      ':limit': previous.maxLuggage - (ride.luggageCount - previous.luggageCount) };
  }
  const confirmedAt = timestamp();
  return [current, ...ride.riders.map(rider => insert({
    destination: 'USER#' + rider.userId,
    [sk]: key(ride)[sk] + '#' + ride.version,
    confirmedAt, rideId: ride.rideId, departureTime: ride.departureTime,
    route: ride.destination, version: ride.version, pickupPoint: rider.pickupPoint,
    pickupPoints: ride.pickupPoints,
    passengers: ride.riders.map(({ userId, name }) => ({ userId, name })),
  }))];
}

function transact(TransactItems) {
  return db.send(new TransactWriteCommand({ TransactItems }));
}

async function commit(ride, previous) {
  try {
    await transact(writes(ride, previous));
  } catch (e) {
    if (e.name === 'TransactionCanceledException' && e.CancellationReasons?.some(
      r => ['ConditionalCheckFailed', 'TransactionConflict'].includes(r.Code))) {
      check(false, 'Ride changed. Refresh availability.', 409);
    }
    throw e;
  }
}

async function logReport(Item) {
  await db.send(new PutCommand({ TableName: reports, Item, ConditionExpression: 'attribute_not_exists(reportId)' }));
}

async function markSent(reportId) {
  await db.send(new UpdateCommand({ TableName: reports, Key: { reportId },
    UpdateExpression: 'SET notifiedAt = :now, notification = :sent',
    ExpressionAttributeValues: { ':now': timestamp(), ':sent': 'SENT' } }));
}

module.exports = { db, users, rides, sk, key, get, query, member, saveProfile, writes, commit, transact, logReport, markSent };
