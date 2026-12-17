'use strict';
// Admin accounts live in this service's own database (admin_db).
module.exports = (mongoose) => {
  if (mongoose.models.Admin) return mongoose.models.Admin;
  return mongoose.model('Admin', new mongoose.Schema({
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
  }, { timestamps: true }));
};
