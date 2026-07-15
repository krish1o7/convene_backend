// ===== CONVENE BACKEND: routes/currency.js =====
// Currency Guide — a tiny local-currency converter plus tipping/etiquette tips
// for international attendees. There is NO external FX API: the local currency
// and the indicative cross-rates are a small STATIC table (EUR for the demo),
// and the tipping tips are a fixed, curated list. This is a pure read endpoint —
// it mutates no shared state and surfaces no member-generated content — so beyond
// the router's auth there is no capacity or membership gating to enforce. Rates
// are returned with an `indicative: true` flag so the client can show a clear
// "rates are approximate" note.
import express from 'express';
import mongoose from 'mongoose';
import Event from '../models/Event.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// The demo local currency. In a real deployment this would be derived from the
// event's venue country; for the demo every event resolves to the euro.
const LOCAL_CURRENCY = {
  code: 'EUR',
  name: 'Euro',
  symbol: '€'
};

// Indicative units of LOCAL currency per 1 unit of the source currency. These are
// illustrative, hand-set constants (not live FX) so conversions are reproducible.
const CURRENCY_RATES = [
  { code: 'USD', name: 'US Dollar',     symbol: '$',  ratePerUnit: 0.92 },
  { code: 'GBP', name: 'British Pound', symbol: '£',  ratePerUnit: 1.17 },
  { code: 'JPY', name: 'Japanese Yen',  symbol: '¥',  ratePerUnit: 0.0061 },
  { code: 'INR', name: 'Indian Rupee',  symbol: '₹',  ratePerUnit: 0.011 }
];

// A curated list of tipping / etiquette tips for the local culture (eurozone /
// continental Europe flavored for the demo). Fixed, ordered, no randomness.
const ETIQUETTE_TIPS = [
  {
    title: 'Tipping is appreciated, not expected',
    body: 'Service is usually included in the bill. Rounding up or leaving 5–10% for good table service is generous and welcome.'
  },
  {
    title: 'Round up at cafés and bars',
    body: 'For a coffee or a drink, simply rounding to the nearest euro is the norm — handing the coins back is perfectly polite.'
  },
  {
    title: 'Taxis and rideshare',
    body: 'Rounding up to the next euro or two is customary; a fixed percentage is not expected.'
  },
  {
    title: 'Hotel staff',
    body: 'A euro or two for housekeeping or for help with luggage is a kind gesture but never required.'
  },
  {
    title: 'Card vs cash',
    body: 'Cards are widely accepted, but tips are often left in cash. Keep a few small coins handy for rounding up.'
  },
  {
    title: 'Splitting the bill',
    body: 'Asking to pay separately is common and easily accommodated — just let the server know before you order.'
  }
];

// GET /api/currency?event=<id>  — the local currency, the static indicative rate
// table, and the tipping/etiquette tips. The client computes conversions locally
// from `ratePerUnit`. Validates the event exists so the guide is always scoped to
// a real event, mirroring the other Event Info endpoints.
router.get('/', async (req, res) => {
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  const ev = await Event.findById(event).lean();
  if (!ev) return res.status(404).json({ message: 'Event not found' });

  res.json({
    event: String(ev._id),
    city: ev.locationName || 'the venue',
    local: LOCAL_CURRENCY,
    indicative: true,
    rates: CURRENCY_RATES,
    tips: ETIQUETTE_TIPS
  });
});

export default router;
