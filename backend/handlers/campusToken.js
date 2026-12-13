'use strict';

const { emailAllowed } = require('../shared/kiit');
const googleIssuers = ['https://accounts.google.com', 'accounts.google.com'];
let keys;

async function verify(token, config, sources) {
  const { jwtVerify, decodeJwt } = await import('jose');
  const google = googleIssuers.includes(decodeJwt(token).iss);
  const audience = google ? config.GOOGLE_CLIENT_ID : config.POOL_CLIENT_ID;
  if (!audience || !config.POOL_ISSUER) throw Error('Missing identity configuration');
  const { payload } = await jwtVerify(token, google ? sources.google : sources.cognito, {
    issuer: google ? googleIssuers : config.POOL_ISSUER,
    audience, algorithms: ['RS256'], requiredClaims: ['sub', 'exp', 'iat'], maxTokenAge: '1h',
  });
  if (!emailAllowed(payload.email) || payload.email_verified !== true ||
      typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > 128 ||
      (google ? payload.hd !== 'kiit.ac.in' || (payload.azp && payload.azp !== audience)
              : payload.token_use !== 'id')) throw Error('Invalid campus identity');
  return {
    sub: google ? 'google-' + payload.sub : payload.sub,
    email: payload.email.toLowerCase(), email_verified: 'true', token_use: 'id',
  };
}

exports.verify = verify;
exports.handler = async event => {
  try {
    const { createRemoteJWKSet } = await import('jose');
    keys ??= {
      google: createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs')),
      cognito: createRemoteJWKSet(new URL(process.env.POOL_ISSUER + '/.well-known/jwks.json')),
    };
    const context = await verify(event.authorizationToken, process.env, keys);
    return { principalId: context.sub, context, policyDocument: {
      Version: '2012-10-17', Statement: [
        { Effect: 'Allow', Action: 'execute-api:Invoke', Resource: event.methodArn },
      ],
    } };
  } catch {
    throw Error('Unauthorized');
  }
};
