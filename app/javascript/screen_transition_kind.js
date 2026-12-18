// Pure: which animation a change of a Room's screen gets (used by screen_transitions.js). No DOM beyond reading
// the two #screen elements, so it runs under node:test.

// What a #screen shows: its phase (the id of its one child), Round and voting position.
export function screenState(screen) {
  const phase = screen?.firstElementChild
  if (!phase) return null
  return { phase: phase.id, round: phase.dataset.round ?? null, position: phase.dataset.position ?? null }
}

// "next-meme" from one Meme to the next of the same Round's vote, "phase" for any other change, and null when the
// screen is the same one again (nothing to animate).
export function transitionKind(from, to) {
  if (!from || !to) return to ? "phase" : null
  const same = from.phase === to.phase && from.round === to.round && from.position === to.position
  if (same) return null
  if (from.phase === "vote" && to.phase === "vote" && from.round === to.round) return "next-meme"
  return "phase"
}
