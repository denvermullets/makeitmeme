import { Controller } from "@hotwired/stimulus"

// The look picker on the create and join forms. Every avatar in it is drawn server-side with all its parts, and
// this flips which face and hat show: an <svg data-live-face> follows the picked face, <svg data-live-hat> the hat.
// Colors are CSS variables on the root, so every avatar inside follows a swatch. The picks ride hidden fields.
export default class extends Controller {
  static targets = ["face", "hat", "color", "tab", "panel"]

  pick(event) {
    const { part, value } = event.currentTarget.dataset
    this.set(part, value)
  }

  pickColor(event) {
    const { value, fill, hatFill } = event.currentTarget.dataset
    this.colorTarget.value = value
    this.element.style.setProperty("--avatar-color", fill)
    this.element.style.setProperty("--avatar-hat", hatFill)
    this.press("[data-action~='avatar-picker#pickColor']", value)
  }

  shuffle() {
    for (const part of ["face", "hat"]) {
      const options = this.options(part)
      this.set(part, sample(options).dataset.value)
    }
    sample([...this.element.querySelectorAll("[data-action~='avatar-picker#pickColor']")]).click()
  }

  showTab(event) {
    const name = event.currentTarget.dataset.panel
    this.tabTargets.forEach((tab) => tab.setAttribute("aria-selected", String(tab.dataset.panel === name)))
    this.panelTargets.forEach((panel) => { panel.hidden = panel.dataset.panel !== name })
  }

  set(part, value) {
    this[`${part}Target`].value = value
    this.element.querySelectorAll(`svg[data-live-${part}]`).forEach((svg) => {
      // SVG elements have no `hidden` property, so the attribute is set directly.
      svg.querySelectorAll(`[data-${part}]`).forEach((layer) => layer.toggleAttribute("hidden", layer.dataset[part] !== value))
    })
    this.press(`[data-part='${part}']`, value)
  }

  options(part) {
    return [...this.element.querySelectorAll(`[data-part='${part}']`)]
  }

  press(selector, value) {
    this.element.querySelectorAll(selector).forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.value === value))
    })
  }
}

function sample(list) {
  return list[Math.floor(Math.random() * list.length)]
}
