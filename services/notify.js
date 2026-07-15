// ===== CONVENE BACKEND: services/notify.js =====
// Central place to create notifications so the mute rule is enforced once.
// If the user muted this category for this event, the notification is
// suppressed at the source (never created) rather than created-then-hidden.
import Notification from '../models/Notification.js';
import NotificationPreference from '../models/NotificationPreference.js';

export const isMuted = async (userId, eventId, category) => {
  const pref = await NotificationPreference.findOne({ user: userId, event: eventId, category });
  return !!(pref && pref.muted);
};

export const createNotification = async (
  userId,
  { eventId = null, title, body = '', category = 'system', sourceType = '', sourceId = '' }
) => {
  if (await isMuted(userId, eventId, category)) return null; // muted → suppressed
  return Notification.create({
    user: userId,
    event: eventId,
    title,
    body,
    category,
    sourceType,
    sourceId
  });
};
