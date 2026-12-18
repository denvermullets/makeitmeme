// Animates the change of a Room's screen. Every phase change (and each new Meme while voting) arrives as one Turbo
// Stream that replaces #screen as a whole (Room::PhaseEngine#broadcast_phase), so this is the one place to hook in.
// Where the browser has View Transitions the old screen animates out and the new one in, with a kind chosen from the
// two screens (see screen_transition_kind.js); the CSS for each kind is in screen_transitions.css. Elsewhere the new
// screen fades in. Nothing animates when the player asked for reduced motion, and a re-send of the same screen (the
// hold after the last Vote) swaps in place.
import { screenState, transitionKind } from "screen_transition_kind"

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)")

function animate(kind, render) {
  const root = document.documentElement
  if (document.startViewTransition && document.visibilityState === "visible") {
    root.dataset.screenTransition = kind
    const transition = document.startViewTransition(render)
    transition.finished.finally(() => delete root.dataset.screenTransition)
    return transition.updateCallbackDone
  }
  return Promise.resolve(render()).then(() => document.getElementById("screen")?.classList.add("screen-enter"))
}

document.addEventListener("turbo:before-stream-render", (event) => {
  const stream = event.target
  if (stream.getAttribute("action") !== "replace" || stream.getAttribute("target") !== "screen") return
  if (reducedMotion.matches) return

  const kind = transitionKind(
    screenState(document.getElementById("screen")),
    screenState(stream.templateContent.querySelector("#screen")),
  )
  if (!kind) return

  const render = event.detail.render
  event.detail.render = (element) => animate(kind, () => render(element))
})
