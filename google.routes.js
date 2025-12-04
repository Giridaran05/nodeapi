const express = require('express');
const passport = require('passport');
const jwt = require('jsonwebtoken');

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET;

router.get('/google', passport.authenticate('google', { scope: ['profile', 'email'] }));

router.get('/google/callback', passport.authenticate('google', { failureRedirect: `${process.env.FRONTEND_URL}/signin`, session: true }),
  (req, res) => {
   
    const user = req.user;
    const token = jwt.sign({ id: user._id, email: user.email }, JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });

    const io = req.app.get('io');
    if (io) io.emit('user:login', { id: user._id, email: user.email, name: user.name });

  
    const redirectUrl = `${process.env.FRONTEND_URL}/auth-success#token=${token}&email=${encodeURIComponent(user.email||'')}`;
    res.redirect(redirectUrl);
  }
);

module.exports = router;
