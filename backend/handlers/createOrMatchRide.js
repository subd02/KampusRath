'use strict';

const { api } = require('../shared/http');
const { profile } = require('../shared/kiit');
const { book } = require('../shared/rides');
const store = require('../shared/store');

exports.handler = api(async (input, identity, resource) => {
  if (resource === '/profile') return store.saveProfile(profile(input, identity));
  return book(input, await store.member(identity));
});
