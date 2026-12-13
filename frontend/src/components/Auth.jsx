'use client';
import { useState, useEffect, useRef } from 'react';
import Script from 'next/script';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { authenticate, googleId, live, signInGoogle } from '@/lib/auth/client';
import { previewEnabled } from '@/lib/api';
import { Submit } from './Campus';

function GoogleLogin() {
  const button = useRef(null);
  const [status, setStatus] = useState('Loading Google sign-in…');
  const [error, setError] = useState('');
  function render() {
    const nonce = crypto.randomUUID();
    const gis = window.google.accounts.id;
    gis.initialize({
      client_id: googleId, hd: 'kiit.ac.in', nonce, auto_select: false,
      callback: async ({ credential }) => {
        setError('');
        setStatus('Verifying your KIIT account…');
        try {
          await signInGoogle(credential, nonce);
          location.replace('/board');
        } catch (err) {
          setStatus('');
          setError(err.message);
        }
      },
    });
    gis.renderButton(button.current, {
      type: 'standard', size: 'large', text: 'continue_with', theme: 'outline',
      width: Math.min(380, button.current.clientWidth),
    });
    setStatus('');
  }
  return (
    <section className="auth panel">
      <div className="picture" />
      <div className="form justify-center min-h-[360px]">
        <Script src="https://accounts.google.com/gsi/client" onReady={render}
          onError={() => { setStatus(''); setError('Google sign-in could not load. Open this page in Chrome or Safari and reload.'); }} />
        <span className="text-sm font-semibold text-[var(--green)]">KIIT Bhubaneswar</span>
        <h1>KIIT sign in</h1>
        <p>Choose your <strong>@kiit.ac.in</strong> Google account to find a ride or share a cab.</p>
        <div ref={button} className="w-full min-h-10" />
        {status && <p role="status">{status}</p>}
        {error && <p role="alert">{error}</p>}
        <p className="small">Google verifies your campus account. No email code or separate password is needed.</p>
      </div>
    </section>
  );
}

export default function Auth(props) {
  return googleId && live ? <GoogleLogin /> : <EmailLogin {...props} />;
}

function EmailLogin({ mode }) {
  const router = useRouter(),
    verify = mode === 'verify',
    signup = mode === 'sign-up';
  const [email, setEmail] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(''),
    [demo, setDemo] = useState(false);
  useEffect(() => {
    setEmail(sessionStorage.getItem('kiit-email') || '');
    setDemo(previewEnabled());
  }, []);
  async function run(action, secret) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const address = email.trim().toLowerCase();
      await authenticate(action, address, secret);
      sessionStorage.setItem('kiit-email', address);
      if (action === 'resend') setMessage('A new code has been sent to your KIIT inbox.');
      else router.replace(signup ? '/verify' : verify ? '/sign-in' : '/board');
    } catch (err) {
      if (err.code === 'UserNotConfirmedException') {
        sessionStorage.setItem('kiit-email', email);
        router.push('/verify');
      } else setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="auth panel">
      <div className="picture" />
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          run(mode, new FormData(e.currentTarget).get('secret'));
        }}
      >
        <h1>{signup ? 'Create account' : verify ? 'Verify KIIT email' : 'KIIT sign in'}</h1>
        <p>
          {verify
            ? 'Enter the six-digit verification code sent to your KIIT inbox.'
            : 'For KIIT students and staff with an @kiit.ac.in address.'}
        </p>
        <label>
          KIIT email
          <input
            required
            type="email"
            value={email}
            autoComplete="username"
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@kiit.ac.in"
          />
        </label>
        {verify ? (
          <label>
            Verification code
            <input
              name="secret"
              required
              autoComplete="one-time-code"
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
            />
          </label>
        ) : (
          <label>
            Password
            <input
              disabled={!live}
              required
              type="password"
              name="secret"
              autoComplete={signup ? 'new-password' : 'current-password'}
            />
          </label>
        )}
        {signup && (
          <p className="small">
            Use at least 12 characters, including uppercase, lowercase, a number and a symbol.
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        {message && <p role="status">{message}</p>}
        {!live && <p className="small">AWS sign-in is not configured. Do not enter a real password.</p>}
        <Submit busy={busy}>
          {signup ? 'Send verification code' : verify ? 'Verify email' : 'Sign in'}
        </Submit>
        {verify ? (
          <button type="button" className="link" disabled={busy} onClick={() => run('resend')}>
            Resend code
          </button>
        ) : (
          <Link className="link" href={signup ? '/sign-in' : '/sign-up'}>
            {signup ? 'Already registered? Sign in' : 'Create a KIIT account'}
          </Link>
        )}
        {demo && (
          <Link className="link" href="/board">
            Explore sample rides
          </Link>
        )}
      </form>
    </div>
  );
}
