'use strict';

const { api } = require('../shared/http');
const { member } = require('../shared/store');
const { book } = require('../shared/rides');

exports.handler = api(async (input, identity) => book(input, await member(identity), true));
