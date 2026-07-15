// ===== CONVENE BACKEND: models/ConflictResolver.js =====
// The Conflict Resolver is a READ-ONLY helper: it surfaces a user's overlapping
// saved sessions and suggests non-conflicting alternatives, all computed live
// from existing Session + SavedSession/Bookmark data. There is therefore no new
// persisted collection — nothing about a conflict needs to be stored, because it
// is always derived from the attendee's current agenda and the program.
//
// This module instead exports the pure helpers the route uses to detect
// time-overlaps and rank alternative sessions by interest-tag overlap. Keeping
// them here (rather than inline in the route) mirrors how the rest of the
// backend separates shaping/logic from request handling, and keeps the route
// readable. All exported names are prefixed `conflictResolver*` to stay unique
// across the shared module/registry.

// Two sessions clash when their [startTime, endTime) intervals overlap. Touching
// at an edge (one ends exactly when the next begins) is NOT a conflict.
export const conflictResolverOverlaps = (a, b) => {
  const aStart = new Date(a.startTime).getTime();
  const aEnd = new Date(a.endTime).getTime();
  const bStart = new Date(b.startTime).getTime();
  const bEnd = new Date(b.endTime).getTime();
  return aStart < bEnd && bStart < aEnd;
};

// How many interest tags two sessions share (case-insensitive). Used to rank a
// suggested alternative: the best stand-in for a clashing session is the
// non-conflicting session that shares the most of its tags.
export const conflictResolverTagOverlap = (a, b) => {
  const aTags = new Set((a.tags || []).map((t) => String(t).toLowerCase()));
  if (aTags.size === 0) return 0;
  let count = 0;
  for (const t of b.tags || []) {
    if (aTags.has(String(t).toLowerCase())) count += 1;
  }
  return count;
};

// Given a clashing session and the full pool of program sessions, pick the best
// alternative: a session that does NOT overlap either of the two clashing
// sessions, ranked by interest-tag overlap with the clashing session (ties
// broken by the soonest start so the suggestion is actionable). Returns null
// when no non-conflicting alternative exists.
export const conflictResolverPickAlternative = (target, other, pool) => {
  const candidates = pool
    .filter((s) => {
      const id = String(s._id);
      if (id === String(target._id) || id === String(other._id)) return false;
      // The alternative must not itself clash with either clashing session.
      return !conflictResolverOverlaps(s, target) && !conflictResolverOverlaps(s, other);
    })
    .map((s) => ({ session: s, score: conflictResolverTagOverlap(target, s) }))
    .sort((x, y) =>
      y.score - x.score ||
      new Date(x.session.startTime) - new Date(y.session.startTime)
    );

  const best = candidates[0];
  if (!best) return null;
  return { session: best.session, sharedTags: best.score };
};
