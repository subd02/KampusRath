'use strict';

const { emailAllowed } = require('../shared/kiit');

exports.handler = async event => {
  if (!emailAllowed(event.request?.userAttributes?.email)) {
    throw new Error('Use your KIIT email ending in @kiit.ac.in. Personal email addresses are not accepted.');
  }
  event.response = { autoConfirmUser: false, autoVerifyEmail: false, autoVerifyPhone: false };
  return event;
};
