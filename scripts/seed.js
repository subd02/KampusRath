'use strict';

const { create, passenger } = require('../backend/shared/rides');
const { pickup } = require('../backend/shared/kiit');
const store = require('../backend/shared/store');

// Synthetic IDs have no Cognito accounts, email addresses, or phone numbers.
const examples = [
  ['05:15', 'BBS', 'C6', 'KP-2', 'Aarav', 1, false],
  ['05:40', 'BBI', 'C3', 'QC-2', 'Ishita', 2, true],
  ['07:00', 'BBS', 'C15', 'QC-3', 'Ananya', 1, true],
  ['08:30', 'BBI', 'C12', 'KP-7AB', 'Rohan', 2, false],
  ['12:15', 'BBS', 'C7', 'KP-2', 'Aditya', 0, false],
  ['14:45', 'BBI', 'C9', 'QC-1', 'Sneha', 1, false],
  ['17:30', 'BBS', 'C1', 'KP-7AB', 'Arjun', 2, false],
  ['19:10', 'BBI', 'C16', 'QC-4', 'Priya', 1, true],
];

function fixtures(day = new Date(Date.now() + 2 * 86400000 + 19800000).toISOString().slice(0, 10)) {
  return examples.map(([clock, destination, id, hostel, name, luggage, womenOnly], i) => {
    const user = { userId: 'demo-' + i, name, hostel };
    const departureTime = day + 'T' + clock + ':00+05:30';
    const ride = create({ destination, departureTime, womenOnly, maxSeats: i % 3 ? 4 : 3 },
      passenger(user, pickup({ id }), luggage));
    return { ...ride, rideId: 'kiit-' + day + '-' + i, demo: true };
  });
}

async function seed() {
  const rides = fixtures(process.env.SEED_DATE);
  console.table(rides.map(r => ({ timeIST: new Date(r.departureTime).toLocaleString('en-IN',
    { timeZone: 'Asia/Kolkata' }), pickup: r.pickupPoints[0].label, destination: r.destination,
    womenOnly: r.womenOnly, bags: r.luggageCount })));
  if (!process.argv.includes('--write')) return console.log('Preview only. No AWS writes.');
  if (!store.rides || !process.env.AWS_REGION) throw new Error('Set RIDES_TABLE and AWS_REGION.');
  if (Date.parse(rides[0].departureTime) <= Date.now()) throw new Error('Choose a future SEED_DATE.');
  await store.transact(rides.flatMap(r => store.writes(r)));
  console.log('Created eight demo rides and their initial trip records.');
}

if (require.main === module) seed().catch(err => { console.error(err.message); process.exitCode = 1; });
module.exports = { fixtures };
