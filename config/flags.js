'use strict';
/**
 * config/flags.js
 * Runtime switches, read from the environment on every call (so they can be
 * changed in Vercel without code changes, and toggled in tests).
 *
 *  AUTO_APPROVE_LISTINGS  default ON.  Listings go live the moment a landlord
 *                         saves them. Admins can still reject / take down any
 *                         listing afterwards (post-moderation).
 *                         Set to "false" to bring back pre-approval.
 *
 *  REQUIRE_VERIFICATION   default OFF. When "true", creating an inquiry,
 *                         maintenance request or tenancy request needs a fully
 *                         verified identity (Ghana Card + face).
 */
module.exports = {
  autoApproveListings: () => process.env.AUTO_APPROVE_LISTINGS !== 'false',
  requireVerification: () => process.env.REQUIRE_VERIFICATION === 'true',
};
