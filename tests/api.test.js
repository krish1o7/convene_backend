// ===== CONVENE BACKEND: tests/api.test.js =====
// Exercises the real app via supertest against a throwaway Mongo database.
// Requires a local mongod (the same one the app uses).
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import app from '../app.js';
import Event from '../models/Event.js';
import Session from '../models/Session.js';

const TEST_URI = 'mongodb://127.0.0.1:27017/convene_test';

let token;
let eventId;
let sessionA;
let sessionB;

beforeAll(async () => {
  await mongoose.connect(TEST_URI);
  await mongoose.connection.dropDatabase();

  // Two sessions that overlap in time → should be flagged as conflicting.
  const event = await Event.create({ name: 'Test Conf', slug: 'test-conf', mode: 'in_person' });
  eventId = String(event._id);
  const start = new Date('2030-01-01T10:00:00Z');
  const end = new Date('2030-01-01T11:00:00Z');
  sessionA = await Session.create({ event: event._id, title: 'Track A', tags: ['ai'], startTime: start, endTime: end });
  sessionB = await Session.create({ event: event._id, title: 'Track B', tags: ['ux'], startTime: start, endTime: end });
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

const authHeader = () => ({ Authorization: `Bearer ${token}` });

describe('auth', () => {
  it('registers and returns a token', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Tester', email: 't@test.com', password: 'pw123456', interests: ['ai'] });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
    token = res.body.token;
  });

  it('rejects a bad login', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 't@test.com', password: 'wrong' });
    expect(res.status).toBe(400);
  });

  it('updates the profile (name, headline, affiliation, interests)', async () => {
    const res = await request(app).put('/api/auth/me').set(authHeader())
      .send({ name: 'Tester Two', headline: 'PhD student', affiliation: 'IITJ', interests: ['hci', 'ai'] });
    expect(res.status).toBe(200);
    expect(res.body.name).toBe('Tester Two');
    expect(res.body.headline).toBe('PhD student');
    expect(res.body.affiliation).toBe('IITJ');
    expect(res.body.interests).toContain('hci');
  });
});

describe('agenda conflict detection', () => {
  it('flags two overlapping saved sessions as conflicting', async () => {
    await request(app).post(`/api/agenda/${sessionA._id}`).set(authHeader());
    await request(app).post(`/api/agenda/${sessionB._id}`).set(authHeader());
    const res = await request(app).get('/api/agenda').set(authHeader());
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    expect(res.body.every((s) => s.conflict === true)).toBe(true);
  });
});

describe('notification control center', () => {
  it('created a traceable agenda notification when a session was saved', async () => {
    const res = await request(app).get('/api/notifications').set(authHeader());
    expect(res.status).toBe(200);
    const agenda = res.body.filter((n) => n.category === 'agenda');
    expect(agenda.length).toBeGreaterThan(0);
    expect(agenda[0].sourceType).toBe('session');
  });

  it('suppresses a muted category at the source', async () => {
    await request(app)
      .put('/api/notifications/preferences')
      .set(authHeader())
      .send({ event: eventId, category: 'sponsor', muted: true });
    const res = await request(app)
      .post('/api/notifications/test')
      .set(authHeader())
      .send({ event: eventId, category: 'sponsor', title: 'Should be suppressed' });
    expect(res.body.suppressed).toBe(true);
  });

  it('does not suppress an unmuted category', async () => {
    const res = await request(app)
      .post('/api/notifications/test')
      .set(authHeader())
      .send({ event: eventId, category: 'system', title: 'Welcome' });
    expect(res.body.suppressed).toBe(false);
  });

  it('clear-all takes the unread count to zero', async () => {
    await request(app).post('/api/notifications/read-all').set(authHeader());
    const res = await request(app).get('/api/notifications/unread-count').set(authHeader());
    expect(res.body.count).toBe(0);
  });
});
