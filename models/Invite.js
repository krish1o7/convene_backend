import mongoose from 'mongoose';

const InviteSchema = new mongoose.Schema(
  {
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    email: { type: String, required: true },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'declined'],
      default: 'pending'
    },
    sentAt: { type: Date, default: Date.now }
  },
  { timestamps: true }
);

InviteSchema.index({ event: 1, email: 1 }, { unique: true });

export default mongoose.model('Invite', InviteSchema);
