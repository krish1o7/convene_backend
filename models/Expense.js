// ===== CONVENE BACKEND: models/Expense.js =====
// A single conference expense an attendee logs for reimbursement. Each expense is
// owner-scoped (tied to the user who created it) and event-scoped (which trip it
// belongs to). Expenses carry a category, a monetary amount in a currency, an
// optional note, the date it was incurred, and whether it is reimbursable. The
// routes list a user's expenses for an event and roll them up into per-category
// and grand totals so the UI can show a summary header.
import mongoose from 'mongoose';

const CATEGORIES = ['travel', 'lodging', 'meals', 'registration', 'other'];

const ExpenseSchema = new mongoose.Schema(
  {
    // The attendee who logged this expense; only they may read or delete it.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // The event this expense belongs to — used to scope the list and totals.
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
    // What the spend was for; constrained to a fixed set for clean roll-ups.
    category: { type: String, enum: CATEGORIES, default: 'other' },
    // The monetary amount, stored as a Number in the given currency.
    amount: { type: Number, default: 0, min: 0 },
    // ISO-ish currency code; defaults to USD.
    currency: { type: String, default: 'USD', trim: true, maxlength: 8 },
    // A free-text note (e.g. "Taxi from airport").
    note: { type: String, default: '', trim: true, maxlength: 500 },
    // When the expense was incurred (not when it was logged).
    date: { type: Date, default: Date.now },
    // Whether this expense is eligible for reimbursement.
    reimbursable: { type: Boolean, default: true }
  },
  { timestamps: true }
);

// The primary read path: a user's expenses for an event, newest first.
ExpenseSchema.index({ user: 1, event: 1, date: -1 });

export const EXPENSE_CATEGORIES = CATEGORIES;
export default mongoose.model('Expense', ExpenseSchema);
