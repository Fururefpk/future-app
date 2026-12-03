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
// Admin's choice (saved from the Properties tab) beats the environment default.
// Cached briefly so listing requests don't hit the database twice.
let _cache = { at: 0, required: undefined };
const TTL_MS = 15000;

const flags = {
  autoApproveListings: () => process.env.AUTO_APPROVE_LISTINGS !== 'false',
  requireVerification: () => process.env.REQUIRE_VERIFICATION === 'true',

  /** true  => a new listing goes live immediately; false => it waits for an admin */
  async shouldAutoApprove() {
    try {
      if (Date.now() - _cache.at > TTL_MS) {
        const Setting = require('../models/Setting');
        const doc = await Setting.findOne({ key: 'listingApproval' }).lean();
        _cache = { at: Date.now(), required: doc?.value?.required };
      }
      if (typeof _cache.required === 'boolean') return !_cache.required;
    } catch (_) { /* database unreachable => use the environment default */ }
    return flags.autoApproveListings();
  },

  clearCache() { _cache = { at: 0, required: undefined }; },
};

module.exports = flags;
