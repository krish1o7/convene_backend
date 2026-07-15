// ===== CONVENE BACKEND: models/ContactsExportLog.js =====
// A lightweight audit trail of when an attendee exported their personal contact
// list for an event. Contacts Export itself is a read-only aggregation over the
// attendee's own connection-related data (their private ConnectionNotes plus any
// accepted Connections) — nothing here stores the contacts themselves. This log
// only records that an export happened (which format, how many contacts, when),
// strictly owner-private: only the `user` who exported can ever read their own
// log. It exists so the export route can note activity without mutating any of
// the source collections it reads from.
import mongoose from 'mongoose';

const ContactsExportLogSchema = new mongoose.Schema(
  {
    // The owner of this export record. All reads/writes are scoped to this user;
    // a log entry is never visible to anyone else (owner-private data).
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // The event the contacts were aggregated for.
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    // Which serialization the attendee pulled, constrained to the supported set.
    format: {
      type: String,
      enum: ['vcard', 'csv', 'json'],
      default: 'json'
    },
    // How many contacts were in the export at the time (for the audit trail).
    contactCount: { type: Number, default: 0, min: 0 }
  },
  { timestamps: true }
);

// The primary read path: one user's export history for an event, newest first.
ContactsExportLogSchema.index({ user: 1, event: 1, createdAt: -1 });

export default mongoose.model('ContactsExportLog', ContactsExportLogSchema);
