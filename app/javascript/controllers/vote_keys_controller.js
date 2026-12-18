import { Controller } from "@hotwired/stimulus"

// Keyboard votes on desktop: 1 Up, 2 Meh, 3 Down, B the Buddy (or Redux). Presses the matching button, so a disabled
// button (vote already cast, no Buddies left) does nothing. Ignored while typing in a field.
export default class extends Controller {
  static targets = ["button"]

  connect() {
    this.onKey = (event) => this.press(event)
    window.addEventListener("keydown", this.onKey)
  }

  disconnect() {
    window.removeEventListener("keydown", this.onKey)
  }

  press(event) {
    if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return
    if (event.target.closest?.("input, textarea, select, [contenteditable]")) return
    const button = this.buttonTargets.find((b) => b.dataset.key === event.key.toLowerCase())
    if (!button || button.disabled) return
    event.preventDefault()
    button.click()
  }
}
