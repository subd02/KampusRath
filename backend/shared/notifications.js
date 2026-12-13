'use strict';

const { SchedulerClient, CreateScheduleCommand } = require('@aws-sdk/client-scheduler');
const { SESClient, SendEmailCommand } = require('@aws-sdk/client-ses');
const scheduler = new SchedulerClient({});
const ses = new SESClient({});
const { key } = require('./store');

async function schedule(ride) {
  // For last-minute departures, notify as soon as the scheduler can run.
  const due = Math.max(Date.now() + 60000, Date.parse(ride.departureTime) - 1800000);
  await scheduler.send(new CreateScheduleCommand({
    Name: 'ride-' + ride.rideId, GroupName: process.env.REMINDER_GROUP,
    ScheduleExpression: 'at(' + new Date(due).toISOString().slice(0, 19) + ')',
    ScheduleExpressionTimezone: 'UTC', FlexibleTimeWindow: { Mode: 'OFF' },
    ActionAfterCompletion: 'DELETE',
    Target: { Arn: process.env.REMINDER_FUNCTION_ARN, RoleArn: process.env.REMINDER_ROLE_ARN,
      Input: JSON.stringify(key(ride)), RetryPolicy: { MaximumRetryAttempts: 3, MaximumEventAgeInSeconds: 900 } },
  }));
}

function email(to, subject, body) {
  const content = Data => ({ Data, Charset: 'UTF-8' });
  return ses.send(new SendEmailCommand({
    Source: process.env.SENDER_EMAIL, Destination: { ToAddresses: [to] },
    Message: { Subject: content(subject), Body: { Text: content(body) } },
  }));
}

module.exports = { schedule, email, scheduler, ses };
