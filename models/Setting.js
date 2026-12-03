'use strict';
const mongoose = require('mongoose');

/**
 * models/Setting.js
 * Small key/value store for switches an admin can change without a redeploy.
 *   key: 'listingApproval'  value: { required: Boolean }
 */
const SettingSchema = new mongoose.Schema({
  key:       { type: String, required: true, unique: true, trim: true },
  value:     { type: mongoose.Schema.Types.Mixed, default: null },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true });

module.exports = mongoose.models.Setting || mongoose.model('Setting', SettingSchema);
