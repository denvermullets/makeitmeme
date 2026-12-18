import { Controller } from "@hotwired/stimulus"
import { Turbo, cable } from "@hotwired/turbo-rails"

// Holds a presence subscription open while this Room page is on screen, so the server can count it.
//
// It also keeps the page in step. Turbo streams have no replay, so a page misses whatever was broadcast while its
// connection was down (a phone asleep, a network blip, a deploy) or before its streams had subscribed. Whenever the
// page's streams (re)connect, or the page comes back on screen, it asks the server for a resync and renders the Turbo
// Stream actions that come back (see RoomPresenceChannel#resync).
export default class extends Controller {
  static values = { code: String }

  async connect() {
    this.ready = false
    this.streamSources = [...document.querySelectorAll("turbo-cable-stream-source")]
    this.observer = new MutationObserver(() => this.resyncWhenConnected())
    this.streamSources.forEach((source) => this.observer.observe(source, { attributeFilter: ["connected"] }))
    this.onVisibilityChange = () => { if (document.visibilityState === "visible") this.resyncWhenConnected() }
    document.addEventListener("visibilitychange", this.onVisibilityChange)

    const controller = this
    const subscription = await cable.subscribeTo({ channel: "RoomPresenceChannel", code: this.codeValue }, {
      connected() { controller.ready = true; controller.resyncWhenConnected() },
      disconnected() { controller.ready = false },
      received(streams) { Turbo.renderStreamMessage(streams) }
    })
    // The page may have gone while the subscription was being set up.
    if (this.observer) this.subscription = subscription
    else subscription.unsubscribe()
  }

  disconnect() {
    this.observer?.disconnect()
    this.observer = null
    document.removeEventListener("visibilitychange", this.onVisibilityChange)
    clearTimeout(this.timer)
    this.subscription?.unsubscribe()
    this.subscription = null
  }

  // Waits until presence and every stream are connected, so nothing broadcast after the resync is missed either.
  // Several triggers close together (all streams reconnecting at once) send one request.
  resyncWhenConnected() {
    clearTimeout(this.timer)
    this.timer = setTimeout(() => {
      if (!this.ready || !this.streamSources.every((source) => source.hasAttribute("connected"))) return

      const phase = document.getElementById("screen")?.dataset.phase
      this.subscription?.perform("resync", { phase })
    }, 100)
  }
}
