'use strict';
// Product catalog managed from the admin API and shown to customers read-only.
module.exports = (mongoose) => {
  if (mongoose.models.Product) return mongoose.models.Product;
  return mongoose.model('Product', new mongoose.Schema({
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true, maxlength: 2000 },
    price: { type: Number, required: true, min: 0 },
    stock: { type: Number, required: true, min: 0, default: 0 },
    active: { type: Boolean, default: true },
    createdBy: { type: String, required: true }, // admin email that created the product
  }, { timestamps: true }));
};
