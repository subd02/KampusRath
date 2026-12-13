export const hosted = process.env.NEXT_PUBLIC_KR_HOSTED === '1';
export let googleId = hosted ? null : process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
let poolId = hosted ? null : process.env.NEXT_PUBLIC_USER_POOL_ID;
let clientId = hosted ? null : process.env.NEXT_PUBLIC_USER_POOL_CLIENT_ID;
export let endpoint = hosted ? null : process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, '');
export let live = !!(endpoint && poolId && clientId);
export const incomplete = hosted || (!live && !!(endpoint || poolId || clientId));

export async function configureHosted() {
  const response = await fetch('/campus.json', { cache: 'no-store' });
  if (!response.ok) throw Error('Missing deployment settings');
  const { ApiUrl, UserPoolId, UserPoolClientId, Region, GoogleClientId } = await response.json();
  if (GoogleClientId && !/^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(GoogleClientId))
    throw Error('Invalid Google client');
  googleId = GoogleClientId;
  if (!/^https:\/\/[a-z0-9]+\.execute-api\.[a-z0-9-]+\.amazonaws\.com\/v1$/.test(ApiUrl)
    || !ApiUrl.includes('.'+Region+'.') || !UserPoolId.startsWith(Region+'_')
    || !/^[a-z0-9]{1,128}$/.test(UserPoolClientId || '')) throw Error('Invalid deployment settings');
  endpoint = ApiUrl;
  poolId = UserPoolId;
  clientId = UserPoolClientId;
  live = true;
}
export const allowed = (email) => /^[a-z0-9._+-]+@kiit\.ac\.in$/i.test(email) && !email.includes('..');

async function client(email) {
  const sdk = await import('amazon-cognito-identity-js');
  const Pool = new sdk.CognitoUserPool({ UserPoolId: poolId, ClientId: clientId, Storage: sessionStorage });
  const user = email
    ? new sdk.CognitoUser({ Username: email, Pool, Storage: sessionStorage })
    : Pool.getCurrentUser();
  return { sdk, Pool, user };
}
const callback = (resolve, reject) => (error, data) => (error ? reject(error) : resolve(data));

export async function authenticate(mode, email, secret) {
  if (!allowed(email)) throw Error('Use your @kiit.ac.in email. Personal email addresses are blocked.');
  if (!live)
    throw Error('Live registration requires the AWS configuration. Use the sample board on this device.');
  const { sdk, Pool, user } = await client(email);
  return new Promise((resolve, reject) => {
    const done = callback(resolve, reject);
    if (mode === 'sign-up')
      return Pool.signUp(
        email,
        secret,
        [new sdk.CognitoUserAttribute({ Name: 'email', Value: email })],
        [],
        done,
      );
    if (mode === 'verify') return user.confirmRegistration(secret, false, done);
    if (mode === 'resend') return user.resendConfirmationCode(done);
    user.authenticateUser(new sdk.AuthenticationDetails({ Username: email, Password: secret }), {
      onSuccess: resolve,
      onFailure: reject,
      newPasswordRequired: () => reject(Error('Contact your campus administrator to reset this account.')),
    });
  });
}

function googleIdentity(jwt, nonce) {
  const encoded = jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
  const data = JSON.parse(atob(encoded));
  if (!googleId || data.aud !== googleId || !allowed(data.email) || data.email_verified !== true ||
      data.hd !== 'kiit.ac.in' || (nonce && data.nonce !== nonce) || !(data.exp * 1000 > Date.now()))
    throw Error('Choose your university Google account ending in @kiit.ac.in.');
  return { email: data.email, userId: 'google-' + data.sub, jwt };
}

export async function signInGoogle(jwt, nonce) {
  googleIdentity(jwt, nonce);
  // Only the API can authenticate the signature and authorize this session.
  const response = await fetch(endpoint + '/rides?view=locations', {
    headers: { Authorization: jwt }, cache: 'no-store', redirect: 'error',
  });
  if (!response.ok) throw Error('KIIT verification failed. Please sign in again.');
  sessionStorage.setItem('kr-google', jwt);
  sessionStorage.removeItem('kiit-email');
}

export async function identity() {
  const jwt = sessionStorage.getItem('kr-google');
  if (jwt) return googleIdentity(jwt);
  const { user } = await client();
  if (!user) throw Error('Please sign in.');
  const session = await new Promise((resolve, reject) => user.getSession(callback(resolve, reject)));
  const token = session.getIdToken();
  const { email, email_verified, sub } = token.payload;
  if (!allowed(email) || email_verified !== true) throw Error('Verify your KIIT account first.');
  return { email, userId: sub, jwt: token.getJwtToken() };
}
export async function logout() {
  sessionStorage.removeItem('kr-google');
  window.google?.accounts?.id.disableAutoSelect();
  (await client()).user?.signOut();
}
