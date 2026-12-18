// Animates the change of a Room's screen. Every phase change (and each new Meme while voting) arrives as one Turbo
// Stream that replaces #screen as a whole (Room::PhaseEngine#broadcast_phase), so this is the one place to hook in.
// Where the browser has View Transitions the old screen animates out and the new one in, with a kind chosen from the
// two screens (see screen_transition_kind.js); the CSS for each kind is in screen_transitions.css. Elsewhere the new
// screen fades in. Nothing animates when the player asked for reduced motion, and a re-send of the same screen (the
// hold after the last Vote) swaps in place.
import { screenState, transitionKind } from "screen_transition_kind"

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)")
let current = null

function animate(kind, render) {
  const root = document.documentElement
  if (document.startViewTransition && document.visibilityState === "visible") {
    root.dataset.screenTransition = kind
    const transition = document.startViewTransition(render)
    current = transition
    // A later transition may have started (and skipped this one) by the time this one finishes: leave its kind.
    transition.finished.finally(() => { if (current === transition) delete root.dataset.screenTransition })
    return transition.updateCallbackDone
  }
  return Promise.resolve(render()).then(() => document.getElementById("screen")?.classList.add("screen-enter"))
}

// Screen replaces run one after another. A View Transition swaps the DOM a frame after it starts, so a second
// replace arriving in between (a resync right after a phase change, say) would otherwise compare itself with the
// old screen, restart the animation, and could even land before the first one's swap. `queued` is what #screen will
// show once every queued replace has run.
let queue = Promise.resolve()
let pending = 0
let queued = null

document.addEventListener("turbo:before-stream-render", (event) => {
  const stream = event.target
  if (stream.getAttribute("action") !== "replace" || stream.getAttribute("target") !== "screen") return

  const next = screenState(stream.templateContent.querySelector("#screen"))
  const kind = reducedMotion.matches
    ? null
    : transitionKind(pending > 0 ? queued : screenState(document.getElementById("screen")), next)
  queued = next
  pending++

  const render = event.detail.render
  event.detail.render = (element) => {
    queue = queue
      .then(() => (kind ? animate(kind, () => render(element)) : render(element)))
      .catch((error) => console.error(error))
      .finally(() => { pending-- })
    return queue
  }
})
