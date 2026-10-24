import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp, getToken } from '../app';
import User from '../app/models/user';

const config = { port: 8080, secret: 'test-secret', tokenExpiresIn: '1h' };

describe('getToken', () => {
  it('accepts JWT and Bearer schemes', () => {
    expect(getToken({ authorization: 'JWT abc' })).toBe('abc');
    expect(getToken({ authorization: 'Bearer abc' })).toBe('abc');
    expect(getToken({ authorization: 'Basic abc' })).toBeNull();
    expect(getToken({})).toBeNull();
  });
});

let mongo;
try {
  const { MongoMemoryServer } = await import('mongodb-memory-server');
  mongo = await MongoMemoryServer.create();
} catch (err) {
  if (process.env.CI) throw err;
  console.warn(`Skipping database tests: ${err.message}`);
}

describe.skipIf(!mongo)('auth API', () => {
  const app = createApp(config, { logging: false });

  beforeAll(async () => {
    await mongoose.connect(mongo.getUri());
    await User.syncIndexes();
  });
  beforeEach(() => User.deleteMany({}));
  afterAll(async () => {
    await mongoose.disconnect();
    await mongo?.stop();
  });

  const signup = (name = 'alice', password = 'password123') => request(app).post('/api/signup').send({ name, password });
  const login = (name = 'alice', password = 'password123') => request(app).post('/api/authenticate').send({ name, password });

  it('signs up, logs in and reads member info', async () => {
    expect((await signup()).status).toBe(201);
    const res = await login();
    expect(res.body.success).toBe(true);
    expect(res.body.token).toMatch(/^JWT /);

    const info = await request(app).get('/api/memberinfo').set('Authorization', res.body.token);
    expect(info.body.msg).toBe('Welcome in the member area alice!');
  });

  it('never puts the password hash in the token', async () => {
    await signup();
    const token = (await login()).body.token.split(' ')[1];
    const payload = jwt.decode(token);
    expect(Object.keys(payload).sort()).toEqual(['exp', 'iat', 'name', 'sub']);
  });

  it('stores a bcrypt hash, not the password', async () => {
    await signup();
    const user = await User.findOne({ name: 'alice' });
    expect(user.password).not.toBe('password123');
    expect(user.password).toMatch(/^\$2[aby]\$/);
  });

  it('rejects duplicates, missing fields and short passwords', async () => {
    await signup();
    expect((await signup()).status).toBe(409);
    expect((await request(app).post('/api/signup').send({ name: 'bob' })).status).toBe(400);
    expect((await signup('carol', 'short')).status).toBe(400);
  });

  it('gives the same 401 for unknown users and wrong passwords', async () => {
    await signup();
    const wrong = await login('alice', 'nope-nope');
    const unknown = await login('nobody', 'password123');
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.msg).toBe(unknown.body.msg);
  });

  it('rejects missing, forged and expired tokens and deleted users', async () => {
    await signup();
    expect((await request(app).get('/api/memberinfo')).status).toBe(401);

    const forged = jwt.sign({ sub: new mongoose.Types.ObjectId().toString(), name: 'x' }, 'wrong-secret');
    expect((await request(app).get('/api/memberinfo').set('Authorization', `JWT ${forged}`)).status).toBe(401);

    const user = await User.findOne({ name: 'alice' });
    const expired = jwt.sign({ sub: user.id, name: 'alice' }, config.secret, { expiresIn: -10 });
    expect((await request(app).get('/api/memberinfo').set('Authorization', `JWT ${expired}`)).status).toBe(401);

    const token = (await login()).body.token;
    await User.deleteMany({});
    expect((await request(app).get('/api/memberinfo').set('Authorization', token)).status).toBe(401);
  });
});
