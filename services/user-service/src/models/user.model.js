'use strict';
// Schema only: no connection and no business logic here.
module.exports = (mongoose) => {
  if (mongoose.models.User) return mongoose.models.User;
  return mongoose.model('User', new mongoose.Schema({
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
  }, { timestamps: true }));
};
