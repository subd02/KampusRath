'use client';
import { useState } from 'react';
import { api } from '@/lib/api';
import { Dialog, Submit, useCampus } from '../Campus';

export default function Report({ trip, close }) {
  const { account } = useCampus();
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [result, setResult] = useState(null);
  async function send(e) {
    e.preventDefault();
    setBusy(true);
    const { rideId, destination, departureTime } = trip;
    try {
      setResult(
        await api('/reports', {
          rideId,
          destination,
          departureTime,
          ...Object.fromEntries(new FormData(e.target)),
        }),
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog title="Report user" close={close}>
      {result ? (
        <div className="form" role="status">
          <p>
            {result.notification === 'LOCAL'
              ? 'Sample report saved in this browser. No email was sent.'
              : result.notification === 'SENT'
                ? 'Incident recorded. The moderator alert was sent.'
                : 'Incident recorded. Moderator email delivery is pending.'}
          </p>
          {result.reportId && <p className="small">Reference {result.reportId}</p>}
          <button className="primary" onClick={close}>
            Done
          </button>
        </div>
      ) : (
        <form className="form" onSubmit={send}>
          <label>
            Co-passenger
            <select required name="reportedUserId">
              {trip.passengers
                .filter((p) => p.userId !== account.userId)
                .map((p) => (
                  <option key={p.userId} value={p.userId}>
                    {p.name}
                  </option>
                ))}
            </select>
          </label>
          <label>
            What happened?
            <textarea required name="reason" maxLength={1500} rows={5} />
          </label>
          <p className="small">
            {account.demo
              ? 'Demo reports are saved locally. Do not include personal information.'
              : 'This sends the incident, rider IDs and trip reference to campus moderators.'}
          </p>
          {error && <p role="alert">{error}</p>}
          <Submit busy={busy}>{account.demo ? 'Save sample report' : 'Send report'}</Submit>
        </form>
      )}
    </Dialog>
  );
}
