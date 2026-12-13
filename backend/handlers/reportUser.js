'use strict';

const { randomUUID } = require('node:crypto');
const { api } = require('../shared/http');
const { check, field } = require('../shared/kiit');
const { reference } = require('../shared/rides');
const store = require('../shared/store');
const notifications = require('../shared/notifications');

exports.handler = api(async (input, { userId }) => {
  const ref = reference(input);
  const ride = await store.get(store.rides, store.key(ref));
  const reportedUserId = field(input.reportedUserId, 100, 'reported user');
  check(userId !== reportedUserId && [userId, reportedUserId].every(id =>
    ride?.riders.some(r => r.userId === id)), 'Reports require a shared trip.', 403);
  const reportId = randomUUID();
  const reason = field(input.reason, 1500, 'reason');
  const timestamp = new Date().toISOString();
  await store.logReport({ ...ref, reporterId: userId, reportedUserId, reportId,
    timestamp, reason, status: 'OPEN', notification: 'PENDING' });
  try {
    await notifications.email(process.env.MODERATOR_EMAIL, 'KAMPUSRATH | KIIT incident ' + reportId,
      ['Report ' + reportId, timestamp, 'Ride ' + ref.rideId, 'Reporter ' + userId,
        'Reported rider ' + reportedUserId, '', reason].join('\n'));
    await store.markSent(reportId);
    return { reportId, notification: 'SENT' };
  } catch (err) {
    console.error('Moderator notification needs review', reportId, err.name);
    return { reportId, notification: 'PENDING' };
  }
});
