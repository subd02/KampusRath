'use strict';

const { check, emailAllowed } = require('./kiit');

function api(action) {
  return async event => {
    const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': process.env.WEB_ORIGIN };
    const respond = (statusCode, data) => ({ statusCode, headers, body: JSON.stringify(data) });
    try {
      const authorizer = event.requestContext?.authorizer;
      const claims = authorizer?.claims ?? authorizer;
      check(claims?.sub && claims.token_use === 'id' && [true, 'true'].includes(claims.email_verified)
        && emailAllowed(claims.email), 'Verify your @kiit.ac.in email to continue.', 403);
      let input = event.queryStringParameters || {};
      if (event.httpMethod !== 'GET') {
        try { input = JSON.parse(event.body); }
        catch { check(false, 'Invalid JSON.'); }
        check(input && typeof input === 'object' && !Array.isArray(input), 'Expected a JSON object.');
      }
      const user = { userId: claims.sub, campusEmail: claims.email.toLowerCase() };
      return respond(200, await action(input, user, event.resource));
    } catch (err) {
      if (err.httpStatus) return respond(err.httpStatus, { message: err.message });
      console.error('Request failed', err.name, err.$metadata?.requestId);
      return respond(503, { message: 'Service unavailable. Please try again.' });
    }
  };
}

module.exports = { api };
