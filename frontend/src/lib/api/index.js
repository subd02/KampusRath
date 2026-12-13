import { endpoint, identity, live, incomplete } from '../auth/client';
import { demo } from './demo.mjs';

export function previewEnabled() {
  return !live && !incomplete && ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
}

export async function api(path, body) {
  if (previewEnabled()) return demo(path, body);
  if (!live) throw Error('Configure the API and Cognito pool to use this site.');
  const { jwt } = await identity().catch(() => {
    location.assign('/sign-in');
    throw Error('Sign in again.');
  });
  const response = await fetch(endpoint + path, {
    method: body ? 'POST' : 'GET',
    cache: 'no-store',
    headers: { Authorization: jwt, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json();
  if (!response.ok) throw Error(data.message || 'Request failed. Please try again.');
  return data;
}
