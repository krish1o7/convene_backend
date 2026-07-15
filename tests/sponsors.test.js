// ===== CONVENE BACKEND: tests/sponsors.test.js =====
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import app from '../app.js';
import Event from '../models/Event.js';
import Sponsor from '../models/Sponsor.js';

const TEST_URI = 'mongodb://127.0.0.1:27017/convene_test_sponsor';
let token, sponsorId;

beforeAll(async () => {
  await mongoose.connect(TEST_URI);
  await mongoose.connection.dropDatabase();
  const reg = await request(app).post('/api/auth/register')
    .send({ name: 'Lead Person', email: 'lead@test.com', password: 'pw123456', interests: ['ai'] });
  token = reg.body.token;
  const event = await Event.create({ name: 'Sponsor Conf', slug: 'sponsor-conf' });
  const sponsor = await Sponsor.create({ event: event._id, companyName: 'Acme', tier: 'gold' });
  sponsorId = String(sponsor._id);
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

const h = () => ({ Authorization: `Bearer ${token}` });

describe('sponsors and ROI', () => {
  it('lists sponsors', async () => {
    const res = await request(app).get('/api/sponsors').set(h());
    expect(res.body.length).toBeGreaterThan(0);
  });

  it('consent-based share captures a BANT lead', async () => {
    const res = await request(app).post(`/api/sponsors/${sponsorId}/share`).set(h())
      .send({ interestLevel: 'hot', budgetAuthority: 'decision_maker', notes: 'wants a demo' });
    expect(res.body.ok).toBe(true);
  });

  it('ROI report reflects the captured lead with intent + authority', async () => {
    await request(app).post(`/api/sponsors/${sponsorId}/visit`).set(h());
    const res = await request(app).get(`/api/sponsors/${sponsorId}/roi`).set(h());
    expect(res.body.totalLeads).toBe(1);
    expect(res.body.byInterest.hot).toBe(1);
    expect(res.body.decisionMakerLeads).toBe(1);
    expect(res.body.boothVisits).toBe(1);
  });
});
