'use client';
import { useEffect, useRef, useState } from 'react';
import { LocateFixed, Maximize2, MapPin, Crosshair, RotateCcw } from 'lucide-react';
import { createMap } from './createMap';
import { distance, nearestPickup } from '../../lib/pickups.mjs';

export default function PickupMap({ sites, point, setPoint, compact = false }) {
  const container = useRef(null);
  const map = useRef(null);
  const current = useRef(point);
  const request = useRef(0);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState('');
  const [attempt, retry] = useState(0);
  const [locating, setLocating] = useState(false);
  const [ready, setReady] = useState(false);
  const site = sites.find(s => s.id === point.id);
  const metres = Math.round(distance(site, point));

  function select(p) {
    request.current++;
    setLocating(false);
    setMessage('');
    if (p === current.current) map.current?.center(p);
    setPoint(p);
  }
  function drop(coords) {
    const next = nearestPickup(sites, coords);
    if (next) return select(next);
    map.current?.center(current.current);
    setMessage('Outside the pickup area. Your pin stayed at the last valid spot. Choose a point inside a green circle.');
  }
  useEffect(() => {
    const controller = new AbortController();
    const error = () => {
      if (!controller.signal.aborted) setFailed('Map unavailable. Choose a campus from the list or retry.');
    };
    createMap(container.current, sites, () => current.current, select, drop, error, controller.signal)
      .then(instance => {
        if (controller.signal.aborted) return instance?.destroy();
        map.current = instance;
        setReady(true);
      }).catch(error);
    return () => {
      controller.abort();
      request.current++;
      map.current?.destroy();
      map.current = null;
    };
  }, [sites, attempt]);
  useEffect(() => {
    if (point !== current.current) {
      current.current = point;
      request.current++;
      setLocating(false);
      setMessage('');
      map.current?.center(point);
    }
  }, [point]);

  function locate() {
    if (!navigator.geolocation) return setMessage('Location is unavailable. Choose a campus or tap the map.');
    setLocating(true);
    setMessage('');
    const id = ++request.current;
    navigator.geolocation.getCurrentPosition(({coords}) => {
      if (id !== request.current) return;
      setLocating(false);
      drop({lng:coords.longitude,lat:coords.latitude});
    }, () => {
      if (id !== request.current) return;
      setLocating(false);
      setMessage('Could not access your location. Allow location access or place the pin manually.');
    }, {enableHighAccuracy:true, timeout:10000, maximumAge:0});
  }

  return (
    <section id={compact ? undefined : 'pickup-map'} className={'mapSection' + (compact ? ' compactMap' : '')} aria-label="KIIT pickup map">
      <div className="mapHeading">
        <h2>KIIT pickup map</h2>
        <button type="button" onClick={locate} disabled={locating}>
          <LocateFixed size={17}/>{locating ? 'Locating…' : 'Use my location'}
        </button>
      </div>
      <p className="small">Tap or drag the pin within 200 m of a KIIT campus.</p>
      <div className="mapFrame">
        <div className="map" ref={container} />
        {ready && <div className="mapActions">
          <button type="button" onClick={() => map.current?.fit()}><Maximize2 size={15}/>All campuses</button>
          <button type="button" aria-label="Center on pickup" title="Center on pickup"
            onClick={() => map.current?.center(point)}><Crosshair size={18}/></button>
        </div>}
      </div>
      <div className="pinReadout" aria-live="polite">
        <MapPin size={19}/>
        <div><strong>{point.label}</strong> · {metres ? metres + ' m from marker' : 'Campus marker'}
          <div>{point.lat.toFixed(5)}, {point.lng.toFixed(5)}</div></div>
        {metres > 0 && <button type="button" onClick={() => select(site)}><RotateCcw size={15}/>Reset</button>}
      </div>
      {message && <p role="alert">{message}</p>}
      {failed && <p role="alert">{failed} <button type="button" className="underline" onClick={() => {
        setReady(false); setFailed(''); setLocating(false); retry(n => n+1);
      }}>Retry map</button></p>}
    </section>
  );
}
