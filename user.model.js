const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  name: { type: String, default: '' },
  email: { type: String, required: true, unique: true, lowercase: true, index: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['user','admin','driver','guest'], default: 'user' }
}, { timestamps: true });

module.exports = mongoose.model('User', userSchema);
