'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { ShieldCheck, Flag, MessageCircle, ChevronDown, MapPin } from 'lucide-react';
import { api } from '@/lib/api';
import { Destination, titles, useCampus, dateText, clock } from '@/components/Campus';
import Report from '@/components/safety/Report';
import { mapLink } from '@/lib/pickups.mjs';

export default function Trips() {
  const [trips, setTrips] = useState(null),
    [error, setError] = useState(''),
    [report, setReport] = useState(null);
  const { account } = useCampus();
  useEffect(() => {
    api('/rides?view=mine')
      .then((data) => setTrips(data.trips))
      .catch((e) => setError(e.message));
  }, []);
  return (
    <>
      <h1 className="pageTitle">My Trips</h1>
      {error ? (
        <p className="panel" role="alert">
          {error}
        </p>
      ) : !trips ? (
        <p>Loading trips…</p>
      ) : !trips.length ? (
        <div className="panel empty emptyTrips">
          <div className="tripsPhoto" role="img" aria-label="The lawn at KIIT School of Management" />
          <h2>No trips yet</h2>
          <p>Your confirmed rides and trip records will appear here.</p>
          <Link className="primary" href="/board">
            Browse departures
          </Link>
        </div>
      ) : (
        trips.map((t) => (
          <article key={t.rideId} className="trip panel">
            <div className="flex flex-wrap gap-4 justify-between items-center">
              <div className="route">
                <Destination code={t.destination} />
                <div>
                  <h2>{titles[t.destination]}</h2>
                  <p>
                    {dateText(t.departureTime)} · {clock(t.departureTime)} IST ·{' '}
                    {account.demo
                      ? 'Sample ride'
                      : Date.parse(t.departureTime) > Date.now()
                        ? 'Confirmed'
                        : 'Departed'}
                  </p>
                </div>
              </div>
              <span className="fare">
                Estimated fare split <strong>₹{t.estimatedFareSplitINR}</strong>
              </span>
            </div>
            <div className="muted">
              <MapPin size={17} /> Your pickup · {t.records[0].pickupPoint.label}
            </div>
              <a className="link" href={mapLink(t.records[0].pickupPoint)} target="_blank" rel="noreferrer">
                Open pickup in Google Maps
              </a>
              <h3>Passengers</h3>
            {t.passengers.map((p) => (
              <div key={p.userId} className="flex items-center justify-between gap-2 flex-wrap">
                <span>
                  {p.name}
                  {p.userId === account.userId ? ' (you)' : ''}
                </span>
                {p.whatsapp && (
                  <a className="link" href={p.whatsapp} target="_blank" rel="noreferrer">
                    <MessageCircle size={16} />
                    Coordinate on WhatsApp
                  </a>
                )}
              </div>
            ))}
            {account.demo && <p className="small">Sample passengers have no WhatsApp numbers.</p>}
            <details>
              <summary>
                <ShieldCheck size={18} /> Trip record <ChevronDown size={16} />
              </summary>
              <p className="small">Ride ID · {t.rideId}</p>
              {t.records.map((r) => (
                <section key={r.version}>
                  <strong>
                    Version {r.version} ·{' '}
                    {dateText(r.confirmedAt, { day: 'numeric', month: 'short', year: 'numeric' })} at{' '}
                    {clock(r.confirmedAt)} IST
                  </strong>
                  <p>{r.passengers.map((p) => p.name).join(', ')}</p>
                  <p>
                    {r.pickupPoints.map((p) => p.label).join(' → ')} → {titles[t.destination]}
                  </p>
                  <p>
                    Your pin · {r.pickupPoint.lat.toFixed(5)}, {r.pickupPoint.lng.toFixed(5)}
                  </p>
                </section>
              ))}
            </details>
            {t.passengers.length > 1 && (
              <button className="report" onClick={() => setReport(t)}>
                <Flag size={16} />
                Report user
              </button>
            )}
          </article>
        ))
      )}
      {report && <Report trip={report} close={() => setReport(null)} />}
    </>
  );
}
