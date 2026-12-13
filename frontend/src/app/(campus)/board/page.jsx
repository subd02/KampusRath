'use client';
import Link from 'next/link';
import { useState, useEffect } from 'react';
import {
  CalendarDays,
  ChevronDown,
  SlidersHorizontal,
  ArrowRight,
  UsersRound,
  MapPin,
  Plane,
  TrainFront,
  Plus,
  UserRound,
  Venus,
  Luggage,
  Building2,
  Ticket,
  Clock3,
} from 'lucide-react';
import { api } from '@/lib/api';
import { day } from '@/lib/api/demo.mjs';
import { Dialog, Destination, Profile, clock, dateText, titles, useCampus } from '@/components/Campus';
import { Booking } from '@/components/rides/Booking';

const defaults = { womenOnly: false, sameHostel: false, luggageCount: 0, period: 'All times' };
const periods = ['All times', 'Morning', 'Afternoon', 'Evening', 'Night'];
function periodOf(value) {
  const h = new Date(Date.parse(value) + 19800000).getUTCHours();
  return periods[h < 5 || h >= 21 ? 4 : h < 12 ? 1 : h < 17 ? 2 : 3];
}
function Filters({ filters, apply, close }) {
  const [draft, set] = useState(filters);
  return (
    <Dialog title="Filter rides" close={close}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          apply(draft);
          close();
        }}
      >
        {[
          ['womenOnly', 'Women only', Venus],
          ['sameHostel', 'Same hostel', Building2],
        ].map(([key, label, Icon]) => (
          <label key={key} className="switch">
            <Icon size={19} />
            {label}
            <input
              type="checkbox"
              checked={draft[key]}
              onChange={(e) => set({ ...draft, [key]: e.target.checked })}
            />
          </label>
        ))}
        <label>
          <span className="flex items-center gap-2">
            <Luggage size={18} />
            Bags to bring
          </span>
          <select
            value={draft.luggageCount}
            onChange={(e) => set({ ...draft, luggageCount: +e.target.value })}
          >
            {[0, 1, 2, 3, 4].map((v) => (
              <option key={v} value={v}>
                {v === 0 ? 'No minimum' : v + ' bag' + (v > 1 ? 's' : '')}
              </option>
            ))}
          </select>
        </label>
        <label>
          Departure time (IST)
          <select value={draft.period} onChange={(e) => set({ ...draft, period: e.target.value })}>
            {periods.map((p, i) => (
              <option key={p} value={p}>
                {p}
                {['', ' · 5 am – noon', ' · noon – 5 pm', ' · 5 – 9 pm', ' · 9 pm – 5 am'][i]}
              </option>
            ))}
          </select>
        </label>
        <div className="flex gap-3">
          <button type="button" className="secondary" onClick={() => set(defaults)}>
            Reset
          </button>
          <button className="primary grow">Apply filters</button>
        </div>
      </form>
    </Dialog>
  );
}

function Ride({ ride: r, join, index }) {
  const free = r.maxSeats - r.seatsTaken;
  const [hour, ampm] = clock(r.departureTime).split(' ');
  return (
    <article className="ride" style={{ '--row': Math.min(index, 5) }}>
      <div className="time">
        <strong>
          {hour} <small>{ampm}</small>
        </strong>
        <span>{dateText(r.departureTime)}</span>
      </div>
      <div className="route">
        <Destination code={r.destination} />
        <div>
          <h3>{titles[r.destination]}</h3>
          <div className="muted">
            <MapPin size={15} />
            {r.pickups[0]}
            {r.pickups.length > 1 ? ' +' + (r.pickups.length - 1) : ''}
            {r.womenOnly && (
              <span className="women">
                <Venus size={13} />
                Women only
              </span>
            )}
          </div>
        </div>
      </div>
      <div className="seats">
        <div aria-hidden="true">
          {Array.from({ length: r.maxSeats }, (_, i) => (
            <UserRound size={17} strokeWidth={2.2} key={i} className={i < r.seatsTaken ? 'filled' : ''} />
          ))}
        </div>
        <span>
          {free} seat{free !== 1 ? 's' : ''} left
        </span>
      </div>
      <div className="price">
        <b>₹{r.estimatedFareSplitINR}</b>
        <span>Est. fare split</span>
      </div>
      <button className="join" onClick={join} aria-description={titles[r.destination] + ' at ' + clock(r.departureTime)}>
        Join ride <ArrowRight size={17} />
      </button>
    </article>
  );
}

export default function Board() {
  const { account } = useCampus();
  const [code, setCode] = useState(''),
    [date, setDate] = useState(''),
    [filters, setFilters] = useState(defaults);
  const [popup, show] = useState(null),
    [data, setData] = useState(null),
    [error, setError] = useState(''),
    [reload, retry] = useState(0);
  const selected = Object.keys(defaults).filter((k) => filters[k] !== defaults[k]).length;
  useEffect(() => {
    let current = true;
    setError('');
    setData(null);
    const { period, ...q } = filters;
    const params = new URLSearchParams(q);
    if (date) {
      params.set('from', date + 'T00:00:00+05:30');
      params.set('to', date + 'T23:59:59.999+05:30');
    }
    api('/rides?' + params)
      .then((res) => {
        if (current) setData(res);
      })
      .catch((e) => {
        if (current) setError(e.message);
      });
    return () => {
      current = false;
    };
  }, [filters, date, reload]);
  const rows = (data?.groups.flatMap((g) => g.rides) || [])
    .filter(
      (r) =>
        (!code || code === r.destination) &&
        (!date || day(r.departureTime) === date) &&
        (filters.period === defaults.period || periodOf(r.departureTime) === filters.period),
    )
    .sort((a, b) => Date.parse(a.departureTime) - Date.parse(b.departureTime));
  const clear = () => {
    setDate('');
    setCode('');
    setFilters(defaults);
  };
  return (
    <>
      <section className="hero">
        <div className="orbit" aria-hidden="true"><Plane /></div>
        <div className="heroCopy">
          <div className="campusLocation"><MapPin size={15}/> KIIT University · Bhubaneswar</div>
          <h1>Departure Board</h1>
          <p>Share a cab to the railway station or airport.</p>
          <div className="flex gap-3">
            <Link className="primary" href="/find-group">
              <UsersRound size={19} /> Find Group
            </Link>
            <Link className="secondary" href="/find-group?mode=create">
              <Plus size={20} /> Create Ride
            </Link>
          </div>
        </div>
        {data && !error && rows.length > 0 && (
          <aside className="departureStats" aria-label="Filtered departures">
            <div><Clock3 size={16}/> Next departure</div>
            <strong>{clock(rows[0].departureTime)}</strong>
            <small>{dateText(rows[0].departureTime)}</small>
            <div><UsersRound size={16}/> Seats available</div>
            <strong>{rows.reduce((sum,r) => sum + r.maxSeats - r.seatsTaken, 0)}</strong>
            <div className="capacity" aria-hidden="true">
              {rows.slice(0,12).map(r => <i key={r.rideId} style={{'--free': (1-r.seatsTaken/r.maxSeats)*100+'%'}}/>)}
            </div>
          </aside>
        )}
      </section>
      <div className="toolbar">
        <div className="tabs" style={{ '--tab': code === 'BBS' ? 1 : code === 'BBI' ? 2 : 0 }}>
          {[
            ['', 'All rides', null],
            ['BBS', 'Railway Station', TrainFront],
            ['BBI', 'Airport', Plane],
          ].map(([id, label, Icon]) => (
            <button key={id} aria-pressed={code === id} onClick={() => setCode(id)}>
              {Icon && <Icon size={18} />}
              {label}
            </button>
          ))}
        </div>
        <div className="flex gap-3 tools">
          <button className="control" onClick={() => show('date')}>
            <CalendarDays size={17} />
            {date ? dateText(date) : 'All dates'}
            <ChevronDown size={15} />
          </button>
          <button className="control" onClick={() => show('filters')}>
            <SlidersHorizontal size={17} />
            Filters{selected > 0 ? ' (' + selected + ')' : ''}
          </button>
        </div>
      </div>
      <div className="boardTitle">
        <h2 aria-live="polite">Term-break rides {data && <span key={rows.length} className="count">{rows.length}</span>}</h2>
        <div className="muted">
          {account.demo && <span>Sample rides</span>}
          <Clock3 size={15} />
          IST
        </div>
      </div>
      {error ? (
        <div role="alert" className="panel">
          {error} <button onClick={() => retry(reload + 1)}>Retry</button>
        </div>
      ) : !data ? (
        <div role="status" className="rides loadingRows">
          <span className="sr-only">Loading departures…</span>
          {[0,1,2].map(i => <div className="ride" aria-hidden="true" key={i}><i/><i/><i/><i/><i/></div>)}
        </div>
      ) : rows.length ? (
        <div className="rides">
          {rows.map((r, i) => (
            <Ride key={r.rideId} index={i} ride={r} join={() => show(r)} />
          ))}
        </div>
      ) : (
        <div className="panel empty">
          <Ticket />
          <h2>No matching rides</h2>
          <p>Try a different date or start a group from your campus.</p>
          <button className="secondary" onClick={clear}>
            Clear filters
          </button>
        </div>
      )}
      {popup === 'date' && (
        <Dialog title="Departure date" close={() => show(null)}>
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              setDate(new FormData(e.target).get('date'));
              show(null);
            }}
          >
            <label>
              Date in Bhubaneswar
              <input name="date" type="date" min={day(Date.now())} defaultValue={date} />
            </label>
            <div className="flex gap-3">
              <button
                className="secondary"
                type="button"
                onClick={() => {
                  setDate('');
                  show(null);
                }}
              >
                All dates
              </button>
              <button className="primary grow">Show rides</button>
            </div>
          </form>
        </Dialog>
      )}
      {popup === 'filters' && <Filters filters={filters} apply={setFilters} close={() => show(null)} />}
      {popup?.rideId && (
        <Dialog title="Join ride" close={() => show(null)}>
          {data.profile ? (
            <Booking ride={popup} profile={data.profile} bags={filters.luggageCount} />
          ) : (
            <Profile onSave={(profile) => setData({ ...data, profile })} />
          )}
        </Dialog>
      )}
    </>
  );
}
