'use client';
import { useRouter } from 'next/navigation';
import { useState, useEffect } from 'react';
import { api } from '@/lib/api';
import { day } from '@/lib/api/demo.mjs';
import { useCampus, titles, dateText, clock, Submit, Destination, Profile } from '@/components/Campus';
import PickupMap from '@/components/maps/PickupMap';

export function Booking({ ride, profile, bags = 0, create = false }) {
  const [mapOpen, setMapOpen] = useState(false);
  const { setNotice, account } = useCampus(),
    router = useRouter();
  const [sites, setSites] = useState([]),
    [point, setPoint] = useState(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const [count, setCount] = useState(bags),
    [capacity, setCapacity] = useState(4);
  useEffect(() => {
    api('/rides?view=locations')
      .then(({ pickups }) => {
        setSites(pickups);
        setPoint(
          pickups.find((p) => p.label === ride?.pickups[0]) ||
            pickups.find((p) => p.id === 'C6') ||
            pickups[0],
        );
      })
      .catch((e) => setError(e.message));
  }, [ride]);
  async function book(e) {
    e.preventDefault();
    const values = new FormData(e.currentTarget);
    setError('');
    setBusy(true);
    try {
      const departureTime =
        ride?.departureTime ||
        new Date(values.get('date') + 'T' + values.get('time') + ':00+05:30').toISOString();
      if (Date.parse(departureTime) <= Date.now()) throw Error('Please choose a future time in IST.');
      const request = {
        destination: ride?.destination || values.get('destination'),
        departureTime,
        pickupPoint: { id: point.id, lat: point.lat, lng: point.lng },
        luggageCount: count,
      };
      if (ride) request.rideId = ride.rideId;
      else
        Object.assign(request, {
          mode: create ? 'create' : 'match',
          womenOnly: values.has('womenOnly'),
          sameHostel: values.has('sameHostel'),
          maxSeats: capacity,
          maxLuggage: 4,
        });
      const res = await api(ride ? '/rides/join' : '/rides', request);
      setNotice(
        (account.demo ? 'Sample ride ' : 'Ride ') +
          (res.action === 'created' ? 'created' : 'joined') +
          '. Your trip record is ready.',
      );
      router.push('/my-trips');
    } catch (err) {
      setBusy(false);
      setError(err.message);
    }
  }
  const max = ride ? Math.min(4, ride.maxLuggage - ride.luggageCount) : 4;
  return (
    <div className={ride ? '' : 'plan'}>
      <form className="form" onSubmit={book}>
        {ride ? (
          <div className="route">
            <Destination code={ride.destination} />
            <div>
              <h3>{titles[ride.destination]}</h3>
              <p className="small">
                {dateText(ride.departureTime)} · {clock(ride.departureTime)} IST
              </p>
            </div>
          </div>
        ) : (
          <>
            <label>
              Destination
              <select name="destination">
                <option value="BBS">Bhubaneswar Railway Station (BBS)</option>
                <option value="BBI">Biju Patnaik Airport (BBI) · Terminal 1</option>
              </select>
            </label>
            <div className="pair">
              <label>
                Date
                <input
                  name="date"
                  type="date"
                  required
                  min={day(Date.now())}
                  defaultValue={day(Date.now() + 86400000)}
                />
              </label>
              <label>
                Departure (IST)
                <input type="time" name="time" required defaultValue="06:30" />
              </label>
            </div>
          </>
        )}
        <label>
          Pickup point
          <select
            required
            value={point?.id || ''}
            onChange={(e) => setPoint(sites.find((s) => s.id === e.target.value))}
          >
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        {!ride && point && <a className="link jumpToMap" href="#pickup-map">Adjust pickup on map</a>}
        {ride && point && (
          <details className="joinMap" onToggle={e => setMapOpen(e.currentTarget.open)}>
            <summary>Adjust pickup on map</summary>
            {mapOpen && <PickupMap compact sites={sites} point={point} setPoint={setPoint} />}
          </details>
        )}
        <div className={create ? 'pair' : ''}>
          <label>
            Luggage
            <select value={count} onChange={(e) => setCount(+e.target.value)}>
              {Array.from({ length: max + 1 }, (_, i) => (
                <option key={i} value={i}>
                  {i === 0 ? 'No bags' : i + ' bag' + (i === 1 ? '' : 's')}
                </option>
              ))}
            </select>
          </label>
          {create && (
            <label>
              Total seats
              <select value={capacity} onChange={(e) => setCapacity(+e.target.value)}>
                {[2, 3, 4, 5, 6].map((i) => (
                  <option key={i}>{i}</option>
                ))}
              </select>
            </label>
          )}
        </div>
        {!ride && profile.gender === 'woman' && (
          <label className="switch">
            Women only
            <input type="checkbox" name="womenOnly" />
          </label>
        )}
        {!ride && !create && (
          <label className="switch">
            Match with my hostel
            <input type="checkbox" name="sameHostel" />
          </label>
        )}
        {ride && (
          <div className="fare">
            Estimated fare split after joining{' '}
            <strong>₹{Math.ceil((ride.destination === 'BBS' ? 350 : 450) / (ride.seatsTaken + 1))}</strong>
          </div>
        )}
        <p className="small">
          {account.demo
            ? 'Demo only. No real booking will be made. '
            : ride?.demo
              ? 'This is a seeded sample ride. '
              : ''}
          {ride
            ? account.demo
              ? 'Your trip record will be saved on this device.'
              : 'You’ll share your pickup and WhatsApp link with co-passengers.'
            : create
              ? 'Your ride will appear on the departure board.'
              : 'We’ll join a nearby group within 30 minutes either side of your time. If none fits, we’ll create a ride.'}
        </p>
        {error && <p role="alert">{error}</p>}
        <Submit busy={busy || !point}>
          {ride ? 'Confirm seat' : create ? 'Create ride' : 'Find Group'}
        </Submit>
      </form>
      {!ride && point && <PickupMap sites={sites} point={point} setPoint={setPoint} />}
    </div>
  );
}

export function Planner({ create }) {
  const [data, setData] = useState(null),
    [error, setError] = useState('');
  useEffect(() => {
    api('/rides')
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);
  return (
    <>
      <h1 className="pageTitle">{create ? 'Create Ride' : 'Find Group'}</h1>
      <div className="panel">
        {error ? (
          <p role="alert">{error}</p>
        ) : !data ? (
          'Loading KIIT pickups…'
        ) : !data.profile ? (
          <Profile onSave={(profile) => setData({ profile })} />
        ) : (
          <Booking key={String(create)} create={create} profile={data.profile} />
        )}
      </div>
    </>
  );
}
