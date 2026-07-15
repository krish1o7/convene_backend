// ===== CONVENE BACKEND: tests/network.test.js =====
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import app from '../app.js';

const TEST_URI = 'mongodb://127.0.0.1:27017/convene_test_net';

let tokenA, tokenB, idA, idB;

const register = async (email) => {
  const res = await request(app).post('/api/auth/register')
    .send({ name: email.split('@')[0], email, password: 'pw123456', interests: ['ai'] });
  return { token: res.body.token, id: res.body.user.id };
};

beforeAll(async () => {
  await mongoose.connect(TEST_URI);
  await mongoose.connection.dropDatabase();
  const a = await register('a@test.com'); tokenA = a.token; idA = a.id;
  const b = await register('b@test.com'); tokenB = b.token; idB = b.id;
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

describe('reciprocity networking', () => {
  it('A sees B in the directory with no connection yet', async () => {
    const res = await request(app).get('/api/network/attendees').set({ Authorization: `Bearer ${tokenA}` });
    expect(res.status).toBe(200);
    const b = res.body.find((u) => u.id === idB);
    expect(b).toBeTruthy();
    expect(b.connection).toBeNull();
  });

  it('A -> B creates a pending request that B sees', async () => {
    await request(app).post('/api/network/connections').set({ Authorization: `Bearer ${tokenA}` }).send({ recipientId: idB });
    const reqs = await request(app).get('/api/network/requests').set({ Authorization: `Bearer ${tokenB}` });
    expect(reqs.body).toHaveLength(1);
    expect(reqs.body[0].from.id).toBe(idA);
  });

  it('B -> A is a mutual match and auto-accepts both sides', async () => {
    await request(app).post('/api/network/connections').set({ Authorization: `Bearer ${tokenB}` }).send({ recipientId: idA });
    const aConns = await request(app).get('/api/network/connections').set({ Authorization: `Bearer ${tokenA}` });
    const bConns = await request(app).get('/api/network/connections').set({ Authorization: `Bearer ${tokenB}` });
    expect(aConns.body).toHaveLength(1);
    expect(bConns.body).toHaveLength(1);
    expect(aConns.body[0].person.id).toBe(idB);
  });

  it('reciprocity stats report the answer rate', async () => {
    const res = await request(app).get('/api/network/stats').set({ Authorization: `Bearer ${tokenA}` });
    expect(res.body.sent).toBeGreaterThan(0);
    expect(res.body.responseRate).toBe(100);
  });

  it('export returns CSV of accepted connections', async () => {
    const res = await request(app).get('/api/network/export').set({ Authorization: `Bearer ${tokenA}` });
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.text).toContain('name,headline,affiliation,interests');
    expect(res.text).toContain('b@test.com'.split('@')[0]);
  });
});
