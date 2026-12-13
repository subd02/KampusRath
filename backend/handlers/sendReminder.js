'use strict';

const { get, sk, rides, users } = require('../shared/store');
const { emailAllowed, destinations, destination } = require('../shared/kiit');
const notifications = require('../shared/notifications');

exports.handler = async event => {
  const ride = await get(rides, { destination: destination(event.destination), [sk]: event[sk] });
  if (!ride || ride.demo || ride.status === 'COMPLETED' || Date.parse(ride.departureTime) <= Date.now()) return;
  const departure = new Date(ride.departureTime).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
  await Promise.all(ride.riders.map(async rider => {
    const user = await get(users, { userId: rider.userId });
    if (!user?.verified || !emailAllowed(user.campusEmail)) return;
    await notifications.email(user.campusEmail, 'KAMPUSRATH | Upcoming KIIT ride',
      ['Departure ' + departure + ' IST', 'Pickup ' + rider.pickupPoint.label,
        'Destination ' + destinations[ride.destination].label,
        'Open My Trips to coordinate with your co-passengers.'].join('\n'));
  }));
};
