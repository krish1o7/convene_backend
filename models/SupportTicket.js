// ===== CONVENE BACKEND: models/SupportTicket.js =====
// A help-desk ticket an attendee opens against an event: a subject + body, with
// a simple lifecycle (open -> closed) that staff can flip. Scoped to (user,
// event) so "my tickets" is a cheap indexed lookup.
import mongoose from 'mongoose';

const SupportTicketSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    subject: { type: String, required: true, trim: true },
    body: { type: String, required: true, trim: true },
    status: { type: String, enum: ['open', 'closed'], default: 'open' }
  },
  { timestamps: true }
);

export default mongoose.model('SupportTicket', SupportTicketSchema);
