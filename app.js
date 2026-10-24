const express = require('express');
const morgan = require('morgan');
const jwt = require('jsonwebtoken');
const User = require('./app/models/user');

/** Accepts "Authorization: JWT <token>" (the original format) or "Bearer <token>". */
function getToken(headers) {
  const [scheme, token] = String(headers.authorization || '').split(' ');
  return /^(JWT|Bearer)$/i.test(scheme) && token ? token : null;
}

function createApp(config, { logging = true } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.urlencoded({ extended: false }));
  app.use(express.json());
  if (logging) app.use(morgan('dev'));

  app.get('/', (req, res) => res.send(`Hello! The API is at http://localhost:${config.port}/api`));

  const api = express.Router();

  // Requires a valid token for an existing user; sets req.user.
  async function requireAuth(req, res, next) {
    const token = getToken(req.headers);
    if (!token) return res.status(401).json({ success: false, msg: 'No token provided.' });
    let payload;
    try {
      payload = jwt.verify(token, config.secret, { algorithms: ['HS256'] });
    } catch {
      return res.status(401).json({ success: false, msg: 'Invalid or expired token.' });
    }
    const user = await User.findById(payload.sub);
    if (!user) return res.status(401).json({ success: false, msg: 'Authentication failed. User not found.' });
    req.user = user;
    return next();
  }

  api.post('/signup', async (req, res) => {
    const { name, password } = req.body || {};
    if (!name || !password) {
      return res.status(400).json({ success: false, msg: 'Please pass name and password.' });
    }
    if (String(password).length < 8) {
      return res.status(400).json({ success: false, msg: 'Password must be at least 8 characters.' });
    }
    if (await User.exists({ name: String(name).trim() })) {
      return res.status(409).json({ success: false, msg: 'Username already exists.' });
    }
    try {
      await User.create({ name: String(name), password: String(password) });
    } catch (err) {
      if (err.name === 'ValidationError') return res.status(400).json({ success: false, msg: err.message });
      throw err;
    }
    return res.status(201).json({ success: true, msg: 'Successful created user' });
  });

  api.post('/authenticate', async (req, res) => {
    const { name, password } = req.body || {};
    const user = name ? await User.findOne({ name: String(name).trim() }) : null;
    // Same message whether the user is missing or the password is wrong.
    if (!user || !password || !(await user.comparePassword(password))) {
      return res.status(401).json({ success: false, msg: 'Authentication failed. Wrong name or password.' });
    }
    // Only the user id and name go in the token -- never the password hash.
    const token = jwt.sign({ sub: user.id, name: user.name }, config.secret, {
      algorithm: 'HS256',
      expiresIn: config.tokenExpiresIn,
    });
    return res.json({ success: true, token: `JWT ${token}` });
  });

  api.get('/memberinfo', requireAuth, (req, res) =>
    res.json({ success: true, msg: `Welcome in the member area ${req.user.name}!` }),
  );

  app.use('/api', api);
  app.use((req, res) => res.status(404).json({ success: false, msg: 'Not found' }));
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ success: false, msg: 'Server error' });
  });

  return app;
}

module.exports = { createApp, getToken };
