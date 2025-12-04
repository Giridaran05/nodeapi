const jwt = require('jsonwebtoken');
const JWT_SECRET = process.env.JWT_SECRET || 'secret';

function authMiddleware(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    let token = null;
    if (authHeader && authHeader.startsWith('Bearer ')) token = authHeader.split(' ')[1];
    if (!token && req.cookies && req.cookies.token) token = req.cookies.token;
    if (!token) return res.status(401).json({ message: 'No token provided' });

    const decoded = jwt.verify(token, JWT_SECRET);
    req.userId = decoded.sub;
    req.userRole = decoded.role;
    req.user = decoded;
    next();
  } catch (err) {
    console.warn('auth error', err && err.message);
    return res.status(401).json({ message: 'Invalid token' });
  }
}

module.exports = { authMiddleware };
