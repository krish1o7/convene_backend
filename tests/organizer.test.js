// ===== CONVENE BACKEND: tests/organizer.test.js =====
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import app from '../app.js';

const TEST_URI = 'mongodb://127.0.0.1:27017/convene_test_org';
let token;

beforeAll(async () => {
  await mongoose.connect(TEST_URI);
  await mongoose.connection.dropDatabase();
  const reg = await request(app).post('/api/auth/register')
    .send({ name: 'Organizer', email: 'org@test.com', password: 'pw123456' });
  token = reg.body.token;
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

const h = () => ({ Authorization: `Bearer ${token}` });

describe('organizer create flow', () => {
  it('creates an event and a session under it', async () => {
    const ev = await request(app).post('/api/events').set(h())
      .send({ name: 'My Real Conf', mode: 'hybrid', locationName: 'Hall X' });
    expect(ev.body.slug).toBe('my-real-conf');

    const s = await request(app).post(`/api/events/${ev.body._id}/sessions`).set(h())
      .send({ title: 'Opening', startTime: '2030-05-01T09:00:00Z', endTime: '2030-05-01T10:00:00Z', track: 'Main' });
    expect(s.body.title).toBe('Opening');

    const list = await request(app).get(`/api/events/${ev.body._id}/sessions`);
    expect(list.body).toHaveLength(1);
  });

  it('rejects an event with no name', async () => {
    const res = await request(app).post('/api/events').set(h()).send({});
    expect(res.status).toBe(400);
  });
});
