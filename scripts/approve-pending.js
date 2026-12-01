'use strict';
/**
 * One-off: publish every listing that is still stuck in "pending".
 *   node scripts/approve-pending.js
 * Needs MONGODB_URI (and optionally DB_NAME) in .env / .env.local.
 */
require('dotenv').config({ path: '.env.local' });
require('dotenv').config();
const mongoose = require('mongoose');
const Property = require('../models/Property');

(async () => {
  const uri = process.env.MONGODB_URI;
  if (!uri) { console.error('MONGODB_URI is not set.'); process.exit(1); }
  await mongoose.connect(uri, { dbName: process.env.DB_NAME || 'future_properties', serverSelectionTimeoutMS: 10000 });
  const r = await Property.updateMany(
    { status: 'pending', isDeleted: false },
    { $set: { status: 'approved', approvedAt: new Date(), rejectionReason: null } },
  );
  console.log(`Published ${r.modifiedCount} pending listing(s).`);
  await mongoose.disconnect();
})().catch(e => { console.error('Failed:', e.message); process.exit(1); });
