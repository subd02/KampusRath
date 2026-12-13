'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const backend = createRequire(require.resolve('../../backend/package.json'));
const { DynamoDBClient, CreateTableCommand } = backend('@aws-sdk/client-dynamodb');
const url = 'http://127.0.0.1:51823';
const prefix = 'Local' + Date.now();
Object.assign(process.env, {
  AWS_REGION:'ap-southeast-2', AWS_ACCESS_KEY_ID:'local', AWS_SECRET_ACCESS_KEY:'local',
  AWS_ENDPOINT_URL:url, AWS_ENDPOINT_URL_DYNAMODB:url, AWS_IGNORE_CONFIGURED_ENDPOINT_URLS:'false',
  USERS_TABLE:prefix+'Users', RIDES_TABLE:prefix+'Rides', REPORTS_TABLE:prefix+'Reports',
  WEB_ORIGIN:'http://localhost:3001', MODERATOR_EMAIL:'demo@example.invalid',
});
const store = backend('./shared/store');
const alerts = backend('./shared/notifications');
const { fixtures } = require('../../scripts/seed');
const db = new DynamoDBClient({ endpoint:url, maxAttempts:1 });
const mail = [], schedules = [];
alerts.email = async (...args)=>mail.push(args);
alerts.schedule = async ride=>schedules.push(ride);

async function table(TableName,...keys) {
  await db.send(new CreateTableCommand({TableName, BillingMode:'PAY_PER_REQUEST',
    KeySchema:keys.map((AttributeName,i)=>({AttributeName,KeyType:i?'RANGE':'HASH'})),
    AttributeDefinitions:keys.map(AttributeName=>({AttributeName,AttributeType:'S'}))}));
}

async function call(handler,sub,body,resource='/rides') {
  const response=await backend('./handlers/'+handler).handler({
    httpMethod:handler==='getRides'?'GET':'POST',resource,
    requestContext:{authorizer:{claims:{sub,email:sub+'@kiit.ac.in',email_verified:'true',token_use:'id'}}},
    queryStringParameters:body,body:JSON.stringify(body)
  });
  return {code:response.statusCode,...JSON.parse(response.body)};
}

test('local transaction race, passenger history, moderation and reminders',async()=>{
  store.db.middlewareStack.add(next=>args=>{
    assert.equal(args.request.hostname,'127.0.0.1');
    return next(args);
  },{step:'build',name:'localOnly'});
  await table(store.users,'userId');
  await table(store.rides,'destination',store.sk);
  await table(process.env.REPORTS_TABLE,'reportId');
  for(const name of ['owner','alice','bob']){
    const res=await call('createOrMatchRide',name,{name,phone:'+919999999999',gender:'woman',hostel:'QC-2'},'/profile');
    assert.equal(res.code,200);
  }
  const input={mode:'create',destination:'BBS',maxSeats:2,luggageCount:1,pickupPoint:{id:'C6'},
    departureTime:new Date(Date.now()+7200000).toISOString()};
  const created=await call('createOrMatchRide','owner',input);
  assert.equal(created.action,'created');
  assert.equal(schedules.length,1);
  const ref={...input,rideId:created.ride.rideId};
  const results=await Promise.all(['alice','bob'].map(sub=>call('joinRide',sub,ref)));
  assert.deepEqual(results.map(r=>r.code).sort(),[200,409]);
  const ride=await store.get(store.rides,store.key(ref));
  assert.equal(ride.status,'LOCKED');
  assert.equal(ride.seatsTaken,2);
  const peer=ride.riders[1].userId, outsider=peer==='alice'?'bob':'alice';
  const history=await call('getRides','owner',{view:'mine'});
  assert.deepEqual(history.trips[0].records.map(r=>r.passengers.length),[2,1]);
  assert.equal((await call('getRides',outsider,{view:'mine'})).trips.length,0);
  assert.ok(history.trips[0].passengers[1].whatsapp.startsWith('https://wa.me/'));
  const report={...ref,reportedUserId:peer,reason:'Test incident'};
  assert.equal((await call('reportUser',outsider,report)).code,403);
  const result=await call('reportUser','owner',report);
  assert.equal(result.notification,'SENT');
  assert.equal((await store.get(process.env.REPORTS_TABLE,{reportId:result.reportId})).notification,'SENT');
  await backend('./handlers/sendReminder').handler(store.key(ref));
  assert.equal(mail.length,3);
  const seed=fixtures().flatMap(ride=>store.writes(ride));
  await store.transact(seed);
  await assert.rejects(store.transact(seed),{name:'TransactionCanceledException'});
  const board=await call('getRides','owner',{});
  assert.equal(board.groups.flatMap(g=>g.rides).length,8);
});
