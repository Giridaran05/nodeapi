const User = require('../models/user.model');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'secret';
const TOKEN_TTL = '7d';

function signToken(user) {
  return jwt.sign({ sub: user._id?.toString?.() ?? user.id, role: user.role, email: user.email }, JWT_SECRET, { expiresIn: TOKEN_TTL });
}

exports.signup = async (req, res) => {
  try {
    let { name = '', email, password, role = 'user' } = req.body;
    if (!email || !password) return res.status(400).json({ message: 'Email and password required' });
    email = String(email).trim().toLowerCase();
    const existing = await User.findOne({ email });
    if (existing) return res.status(409).json({ message: 'Email already registered' });
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({ name, email, passwordHash, role });
    const token = signToken(user);
    return res.status(201).json({ token, user: { id: user._id, name: user.name, email: user.email, role: user.role } });
  } catch (err) {
    console.error('signup error', err);
    if (err && err.code === 11000) return res.status(409).json({ message: 'Email already registered' });
    return res.status(500).json({ message: 'Server error' });
  }
};

exports.login = async (req, res) => {
  try {
    let { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ message: 'Email and password required' });
    email = String(email).trim().toLowerCase();
    const user = await User.findOne({ email });
    if (!user) return res.status(401).json({ message: 'Invalid credentials' });
    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) return res.status(401).json({ message: 'Invalid credentials' });
    const token = signToken(user);
    return res.json({ token, user: { id: user._id, name: user.name, email: user.email, role: user.role } });
  } catch (err) {
    console.error('login error', err);
    return res.status(500).json({ message: 'Server error' });
  }
};

exports.me = async (req, res) => {
  try {
    if (!req.userId) return res.status(401).json({ message: 'Not authenticated' });
    const user = await User.findById(req.userId).select('-passwordHash');
    if (!user) return res.status(404).json({ message: 'User not found' });
    return res.json({ user });
  } catch (err) {
    console.error('me error', err);
    return res.status(500).json({ message: 'Server error' });
  }
};

exports.guest = async (req, res) => {
  try {
    const now = Date.now();
    const guestEmail = `guest+${now}@local`;
    const guestName = 'Guest User';
    const guestPassword = `guest-${now}`;
    const passwordHash = await bcrypt.hash(guestPassword, 10);
    const guest = await User.create({ name: guestName, email: guestEmail, passwordHash, role: 'guest' });
    const token = signToken(guest);
    return res.status(201).json({ token, user: { id: guest._id, name: guest.name, email: guest.email, role: guest.role } });
  } catch (err) {
    console.error('guest signup error', err);
    return res.status(500).json({ message: 'Guest sign-in failed' });
  }
};

exports.logout = async (req, res) => {
  try {
    return res.json({ message: 'Logged out (client clears token)' });
  } catch (err) {
    console.error('logout error', err);
    return res.status(500).json({ message: 'Logout failed' });
  }
};
