const crypto = require('node:crypto');

const isProduction = process.env.NODE_ENV === 'production';
if (isProduction && !process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET must be set in production');
}

module.exports = {
  port: Number(process.env.PORT) || 8080,
  database: process.env.DATABASE_URL || 'mongodb://127.0.0.1:27017/exocloud',
  // Development fallback: a random secret per start (tokens reset on restart).
  secret: process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex'),
  tokenExpiresIn: process.env.JWT_EXPIRES_IN || '1h',
};
