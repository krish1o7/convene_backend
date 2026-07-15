// ===== CONVENE BACKEND: routes/expenses.js =====
// Expense Tracker — an attendee's private log of conference spending for
// reimbursement. Each expense is owner-scoped: only the user who created it can
// read or delete it. List the signed-in user's expenses for an event (newest
// first) alongside a `totals` object that rolls the amounts up by category and
// into a grand total, create a new expense, or delete one.
import express from 'express';
import mongoose from 'mongoose';
import Expense, { EXPENSE_CATEGORIES } from '../models/Expense.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.use(authMiddleware);

// Shape an expense for the client, keyed by `id`.
const expenseView = (e) => ({
  id: String(e._id),
  category: e.category,
  amount: e.amount,
  currency: e.currency,
  note: e.note || '',
  date: e.date,
  reimbursable: e.reimbursable,
  createdAt: e.createdAt
});

// Roll a list of expenses up into per-category subtotals and a grand total.
const buildTotals = (expenses) => {
  const byCategory = {};
  for (const cat of EXPENSE_CATEGORIES) byCategory[cat] = 0;
  let grand = 0;
  for (const e of expenses) {
    const amt = Number(e.amount) || 0;
    byCategory[e.category] = (byCategory[e.category] || 0) + amt;
    grand += amt;
  }
  return { byCategory, grand };
};

// GET /?event=  — the signed-in user's expenses for an event, newest first, plus
// a `totals` object (by category and grand total).
router.get('/', async (req, res) => {
  const me = req.user._id;
  const { event } = req.query;
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }
  const expenses = await Expense.find({ user: me, event }).sort({ date: -1, createdAt: -1 });
  res.json({
    expenses: expenses.map(expenseView),
    totals: buildTotals(expenses)
  });
});

// POST /  {event, category, amount, currency, note, date, reimbursable}  — log a
// new expense for the signed-in user.
router.post('/', async (req, res) => {
  const me = req.user._id;
  const { event, category, amount, currency, note, date, reimbursable } = req.body || {};
  if (!event || !mongoose.isValidObjectId(event)) {
    return res.status(400).json({ message: 'Valid event required' });
  }

  const safeCategory = EXPENSE_CATEGORIES.includes(category) ? category : 'other';
  const n = Number(amount);
  const safeAmount = Number.isFinite(n) && n >= 0 ? n : 0;
  const safeCurrency = currency && String(currency).trim() ? String(currency).trim() : 'USD';
  const parsedDate = date ? new Date(date) : new Date();
  const safeDate = isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

  const expense = await Expense.create({
    user: me,
    event,
    category: safeCategory,
    amount: safeAmount,
    currency: safeCurrency,
    note: note ? String(note).trim() : '',
    date: safeDate,
    reimbursable: reimbursable === undefined ? true : !!reimbursable
  });
  res.json(expenseView(expense));
});

// DELETE /:id  — remove an expense. Owner only.
router.delete('/:id', async (req, res) => {
  const me = String(req.user._id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid expense' });
  }
  const expense = await Expense.findById(req.params.id);
  if (!expense) return res.status(404).json({ message: 'Expense not found' });

  // Authorization: only the owner may delete their expense (prevents IDOR).
  if (String(expense.user) !== me) {
    return res.status(403).json({ message: 'Not your expense' });
  }

  await expense.deleteOne();
  res.json({ ok: true, id: String(expense._id) });
});

export default router;
