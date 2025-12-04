require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const Shipment = require('../models/Shipment');
const bcrypt = require('bcryptjs');

async function run() {
  await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/courier');
  await User.deleteMany({});
  const pw = await bcrypt.hash('password', 10);
  const admin = await User.create({ name: 'Admin', email: 'admin@local', passwordHash: pw, role: 'admin' });
  const customer = await User.create({ name: 'Customer', email: 'user@local', passwordHash: pw, role: 'customer' });
  console.log({ admin, customer });
  process.exit(0);
}
run().catch(e => { console.error(e); process.exit(1); });
