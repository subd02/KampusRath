'use client';
import { useState, useEffect, useContext, createContext, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutGrid,
  UsersRound,
  BriefcaseBusiness,
  ChevronDown,
  X,
  ArrowRight,
  TrainFront,
  Plane,
  CheckCircle2,
} from 'lucide-react';
import { api, previewEnabled } from '@/lib/api';
import { profile as sample, reset } from '@/lib/api/demo.mjs';
import { live, identity, logout, hosted, configureHosted } from '@/lib/auth/client';

const Context = createContext(null);
export const useCampus = () => useContext(Context);
export const titles = { BBS: 'Bhubaneswar Railway Station', BBI: 'Biju Patnaik Airport' };
export const dateText = (value, opts = { weekday: 'short', day: 'numeric', month: 'short' }) =>
  new Date(value).toLocaleDateString('en-GB', { ...opts, timeZone: 'Asia/Kolkata' });
export const clock = (value) =>
  new Date(value).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });
export const navigation = [
  ['/board', 'Departure Board', LayoutGrid],
  ['/find-group', 'Find Group', UsersRound],
  ['/my-trips', 'My Trips', BriefcaseBusiness],
];
export function Destination({ code }) {
  const Icon = code === 'BBS' ? TrainFront : Plane;
  return (
    <span className={'transport ' + code}>
      <Icon size={22} />
    </span>
  );
}

export function Dialog({ title, children, close }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <section>
        <div className="flex items-center justify-between gap-4 mb-5">
          <h2>{title}</h2>
          <button type="button" className="icon" aria-label="Close" onClick={close}>
            <X size={20} />
          </button>
        </div>
        {children}
      </section>
    </dialog>
  );
}

export function Campus({ children }) {
  const [ready, setReady] = useState(!hosted);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (hosted) configureHosted().then(() => setReady(true)).catch(() => setFailed(true));
  }, []);
  if (failed) return <main className="wrap" role="alert">KIIT service settings are unavailable. Please reload.</main>;
  return ready ? <Session>{children}</Session> : <main className="wrap">Connecting to KIIT rides…</main>;
}

function Session({ children }) {
  const path = usePathname(),
    router = useRouter();
  const [account, setAccount] = useState(null),
    [menu, setMenu] = useState(false),
    [issue, setIssue] = useState('');
  const [notice, setNotice] = useState('');
  const auth = ['/sign-in', '/sign-up', '/verify'].includes(path);
  useEffect(() => {
    setMenu(false);
    if (auth) return;
    let active = true;
    if (previewEnabled()) setAccount({ ...sample, demo: true });
    else if (!live) setIssue('AWS configuration is missing. Set the API URL, Cognito pool and client ID.');
    else
      identity()
        .then(({ email, userId }) => {
          if (active) setAccount({ email, userId });
        })
        .catch(() => router.replace('/sign-in'));
    return () => {
      active = false;
    };
  }, [path, auth, router]);
  useEffect(() => {
    if (notice) {
      const id = setTimeout(() => setNotice(''), 5000);
      return () => clearTimeout(id);
    }
  }, [notice]);
  const brand = (
    <Link href="/board" className="brand" aria-label="KampusRath home">
      <svg
        viewBox="0 0 48 40"
        width="44"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M2 15h9m-6 6h5m-8 6h5M13 28l2-10 6-10h16l5 10v10h-3m-19 0h11M16 18h25M24 12l-3 5" />
        <circle cx="16.5" cy="29" r="4" />
        <circle cx="35.5" cy="29" r="4" />
      </svg>
      Kampus<span>Rath</span>
    </Link>
  );
  return (
    <Context.Provider value={{ account, setNotice }}>
      <header>
        <div className="wrap head">
          {brand}
          {!auth && (
            <>
              <nav>
                {navigation.map(([href, label, Icon]) => (
                  <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}>
                    <Icon size={18} />
                    {label}
                  </Link>
                ))}
              </nav>
              {account && (
                <button className="account" onClick={() => setMenu(true)} aria-label="Open account">
                  <span className="mode">{account.demo ? 'Demo mode' : 'KIIT verified'}</span>
                  <span className="avatar">
                    {account.demo ? 'AD' : account.email.slice(0, 2).toUpperCase()}
                  </span>
                  <ChevronDown size={16} />
                </button>
              )}
            </>
          )}
        </div>
      </header>
      {notice && (
        <div role="status" className="toast">
          <CheckCircle2 size={20} />
          {notice}
        </div>
      )}
      {menu && (
        <Dialog title={account.demo ? 'Demo account' : 'KIIT account'} close={() => setMenu(false)}>
          <p>{account.demo ? 'Ananya Das · QC-2 · Sample rider' : account.email}</p>
          {account.demo ? (
            <>
              <p className="my-4">
                Sample bookings and reports stay in this browser. No real rides or emails are created.
              </p>
              <button
                className="secondary w-full"
                onClick={() => {
                  reset();
                  location.assign('/board');
                }}
              >
                Reset sample rides
              </button>
              <Link className="primary w-full mt-3" href="/sign-in">
                KIIT sign in <ArrowRight size={17} />
              </Link>
            </>
          ) : (
            <button
              className="primary mt-5"
              onClick={async () => {
                await logout();
                setAccount(null);
                router.replace('/sign-in');
              }}
            >
              Sign out
            </button>
          )}
        </Dialog>
      )}
      <main className="wrap">
        {auth || account ? children : <p className="panel">{issue || 'Checking your account…'}</p>}
      </main>
    </Context.Provider>
  );
}

export function Submit({ busy, children }) {
  return (
    <button disabled={busy} type="submit" className="primary w-full">
      {busy ? 'Please wait…' : children}
    </button>
  );
}

export function Profile({ onSave }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  return (
    <form
      className="form"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          onSave(await api('/profile', Object.fromEntries(new FormData(e.currentTarget))));
        } catch (err) {
          setError(err.message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <h2>Complete your KIIT profile</h2>
      <label>
        Name
        <input name="name" required maxLength={70} autoComplete="name" />
      </label>
      <label>
        Hostel or staff residence
        <input required name="hostel" placeholder="e.g. KP-2 or QC-3" maxLength={50} />
      </label>
      <label>
        WhatsApp number
        <input
          type="tel"
          name="phone"
          placeholder="+91"
          required
          pattern="\+[1-9][0-9]{7,14}"
          autoComplete="tel"
        />
      </label>
      <label>
        Gender
        <select required name="gender" defaultValue="">
          <option value="" disabled>
            Choose one
          </option>
          <option value="woman">Woman</option>
          <option value="man">Man</option>
          <option value="other">Other</option>
          <option value="undisclosed">Prefer not to say</option>
        </select>
      </label>
      <p className="small">
        Gender determines women-only eligibility and cannot be edited. Upcoming co-passengers can see your
        WhatsApp link.
      </p>
      {error && <p role="alert">{error}</p>}
      <Submit busy={busy}>Save and continue</Submit>
    </form>
  );
}
