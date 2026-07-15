// ===== CONVENE BACKEND: tests/memory.test.js =====
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import app from '../app.js';
import Event from '../models/Event.js';
import Session from '../models/Session.js';

const TEST_URI = 'mongodb://127.0.0.1:27017/convene_test_mem';
let token, sessionId, eventId;

beforeAll(async () => {
  await mongoose.connect(TEST_URI);
  await mongoose.connection.dropDatabase();
  const reg = await request(app).post('/api/auth/register')
    .send({ name: 'Mem', email: 'm@test.com', password: 'pw123456', interests: ['ai'] });
  token = reg.body.token;
  const event = await Event.create({ name: 'Mem Conf', slug: 'mem-conf' });
  eventId = String(event._id);
  const s = await Session.create({ event: event._id, title: 'Keynote', track: 'Plenary', startTime: new Date('2030-01-01T10:00:00Z'), endTime: new Date('2030-01-01T11:00:00Z') });
  sessionId = String(s._id);
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

const h = () => ({ Authorization: `Bearer ${token}` });

describe('memory / post-event', () => {
  it('upserts and reads a session note', async () => {
    await request(app).put(`/api/memory/notes/${sessionId}`).set(h()).send({ body: 'great talk' });
    const res = await request(app).get(`/api/memory/notes/${sessionId}`).set(h());
    expect(res.body.body).toBe('great talk');
  });

  it('saves session feedback', async () => {
    const res = await request(app).put(`/api/memory/feedback/${sessionId}`).set(h()).send({ rating: 5, comment: 'loved it' });
    expect(res.body.rating).toBe(5);
  });

  it('builds a recap reflecting saved sessions, connections, and notes', async () => {
    await request(app).post(`/api/agenda/${sessionId}`).set(h());
    const res = await request(app).get('/api/memory/recap').set(h());
    expect(res.body.sessionsSaved).toBe(1);
    expect(res.body.notes).toBe(1);
    expect(res.body.topTracks).toContain('Plenary');
  });
});
