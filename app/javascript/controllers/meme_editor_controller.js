import { Controller } from '@hotwired/stimulus'
import { DirectUpload } from '@rails/activestorage'
import { drawMeme, FONT_FAMILY } from 'meme_render'
import { msUntilZero, memeBody, failureMessage } from 'meme_submit'
import { saveDraft, loadDraft, clearDraft, clearOtherDrafts, saveLayout, loadLayout, clearLayout } from 'caption_draft'
import { HANDLE_DIRS, toPx, fromPx, dragBox } from 'text_box_geometry'

const MAX_CHARS = 80
const images = {}

function loadImage(url) {
  images[url] ||= new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = url
  })
  return images[url]
}

// The Meme editor: one Template of the Player's Hand at a time, a field per Text Box, live canvas preview.
// Over the canvas sits one handle-box per Text Box: the Player can drag a box to move it, and drag the selected
// box's handles to resize it. That only changes `this.boxes`, this Player's copy of the Template's boxes, which is
// what gets drawn and baked; the Template itself never changes, and the server only ever sees the PNG and texts.
// Submit (and the auto-submit at the client's zero) redraws without outlines, bakes the same canvas to a PNG,
// direct-uploads it and posts the blob's signed_id with the Template id and caption texts.
export default class extends Controller {
  static targets = ['loading', 'body', 'stage', 'overlay', 'resetButton', 'canvas', 'fields', 'position', 'name', 'previousButton', 'nextButton',
    'error', 'submitButton', 'submitted', 'submittedImage']
  static values = { hand: Array, submitUrl: String, directUploadUrl: String, deadline: String, serverNow: String,
    roundKey: String }

  async connect() {
    this.connectedAt = Date.now()
    this.index = 0
    this.captions = []
    this.boxes = []
    this.selected = null
    this.images = []
    clearOtherDrafts(this.roundKeyValue)
    try {
      await document.fonts.load(`40px ${FONT_FAMILY}`, 'ABC')
    } catch (error) {
      console.warn('Anton failed to load, falling back', error)
    }
    this.images = await Promise.all(this.handValue.map((template) => loadImage(template.url)))
    if (!this.element.isConnected) return
    this.loadingTarget.hidden = true
    this.bodyTarget.hidden = false
    this.show()
    this.armAutoSubmit()
  }

  get template() { return this.handValue[this.index] }
  get templateId() { return this.template?.id }
  get canvas() { return this.canvasTarget }

  previous() { this.go(-1) }
  next() { this.go(1) }

  // Moving to another Template discards the caption, and its draft.
  go(step) {
    const index = this.index + step
    if (index < 0 || index >= this.handValue.length) return
    clearDraft(this.roundKeyValue, this.templateId)
    this.index = index
    this.captions = []
    this.boxes = []
    this.show()
  }

  input(event) {
    this.captions[Number(event.target.dataset.box)] = event.target.value
    saveDraft(this.roundKeyValue, this.templateId, this.captions)
    this.schedule()
  }

  show() {
    const template = this.template
    if (!this.captions.length) this.captions = loadDraft(this.roundKeyValue, template.id, template.boxes.length)
    if (!this.boxes.length) this.boxes = loadLayout(this.roundKeyValue, template.id, template.boxes)
    this.selected = null
    const img = this.images[this.index]
    if (img?.naturalWidth) this.stageTarget.style.setProperty('--ar', `${img.naturalWidth} / ${img.naturalHeight}`)
    this.positionTarget.textContent = `Template ${this.index + 1} of ${this.handValue.length}`
    this.nameTarget.textContent = template.name
    this.previousButtonTarget.disabled = this.index === 0
    this.nextButtonTarget.disabled = this.index === this.handValue.length - 1
    this.fieldsTarget.replaceChildren(...template.boxes.map((_, n) => this.field(n)))
    this.fieldsTarget.querySelectorAll('input').forEach((input) => {
      input.value = this.captions[Number(input.dataset.box)] || ''
    })
    this.renderStage()
    this.redraw()
  }

  field(n) {
    const label = document.createElement('label')
    label.textContent = `Caption ${n + 1}`
    const input = document.createElement('input')
    input.type = 'text'
    input.maxLength = MAX_CHARS
    input.placeholder = `Caption for box ${n + 1}`
    input.dataset.box = n
    input.dataset.action = 'input->meme-editor#input focus->meme-editor#focusField'
    label.append(input)
    return label
  }

  schedule() {
    cancelAnimationFrame(this.frame)
    this.frame = requestAnimationFrame(() => this.redraw())
  }

  redraw({ outlines = true } = {}) {
    drawMeme(this.canvasTarget, { ...this.template, boxes: this.boxes }, this.images[this.index], this.captions,
             { outlines })
  }

  // ---- Moving and resizing Text Boxes ----
  // Boxes are placed in percent of the stage, which has the image's aspect ratio, so they line up with the canvas at
  // any display size. Elements are reused so a drag in progress keeps its element.
  renderStage() {
    const overlay = this.overlayTarget
    while (overlay.children.length > this.boxes.length) overlay.lastElementChild.remove()
    while (overlay.children.length < this.boxes.length) overlay.append(this.buildBoxElement())
    this.boxes.forEach((box, index) => {
      const el = overlay.children[index]
      el.dataset.boxIndex = index
      el.classList.toggle('selected', index === this.selected)
      el.querySelector('.tbe-num').textContent = index + 1
      Object.assign(el.style, {
        left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%`,
        transform: `rotate(${box.angle || 0}deg)`,
      })
    })
    this.fieldsTarget.querySelectorAll('label').forEach((label, index) => {
      label.classList.toggle('selected', index === this.selected)
    })
    this.resetButtonTarget.hidden = this.boxes.every((box, i) => this.sameGeometry(box, this.template.boxes[i]))
  }

  buildBoxElement() {
    const el = document.createElement('div')
    el.className = 'tbe-box'
    el.innerHTML = '<span class="tbe-num"></span>' + Object.entries(HANDLE_DIRS).map(([name, [sx, sy]]) =>
      `<i class="tbe-handle" data-handle="${name}" style="left:${(sx + 1) * 50}%;top:${(sy + 1) * 50}%"></i>`
    ).join('')
    return el
  }

  sameGeometry(a, b) {
    return ['x', 'y', 'w', 'h'].every((key) => a[key] === b[key])
  }

  select(index) {
    if (this.selected === index) return
    this.selected = index
    this.renderStage()
  }

  focusField(event) {
    this.select(Number(event.target.dataset.box))
  }

  // Press on a handle of the selected box resizes it, anywhere else on a box moves it (and selects it), on the bare
  // image deselects. Mouse, touch and pen all arrive as pointer events.
  pointerDown(event) {
    if (event.button > 0 || this.busy || this.submittedMeme) return
    const boxEl = event.target.closest('[data-box-index]')
    if (!boxEl) {
      this.select(null)
      return
    }
    const index = Number(boxEl.dataset.boxIndex)
    const handleEl = event.target.closest('[data-handle]')
    const handle = handleEl && index === this.selected ? handleEl.dataset.handle : null
    this.select(index)
    event.preventDefault()
    const rect = this.stageTarget.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    this.drag = {
      mode: handle ? 'resize' : 'move', handle, index, rect, W: rect.width, H: rect.height, moved: false,
      start: { x: event.clientX - rect.left, y: event.clientY - rect.top },
      b0: toPx(this.boxes[index], rect.width, rect.height),
    }
    this.stageTarget.setPointerCapture(event.pointerId)
    this.onMove = (e) => this.pointerMove(e)
    this.onEnd = () => this.pointerEnd()
    this.stageTarget.addEventListener('pointermove', this.onMove)
    this.stageTarget.addEventListener('pointerup', this.onEnd)
    this.stageTarget.addEventListener('pointercancel', this.onEnd)
  }

  pointerMove(event) {
    const d = this.drag
    if (!d) return
    const dx = event.clientX - d.rect.left - d.start.x, dy = event.clientY - d.rect.top - d.start.y
    if (Math.abs(dx) + Math.abs(dy) > 2) d.moved = true
    if (!d.moved) return
    const next = dragBox({ mode: d.mode, handle: d.handle, b0: d.b0, dx, dy, W: d.W, H: d.H })
    const { x, y, w, h } = fromPx(next, d.W, d.H)
    Object.assign(this.boxes[d.index], { x, y, w, h })
    this.renderStage()
    this.schedule()
  }

  pointerEnd() {
    const d = this.drag
    this.drag = null
    this.stageTarget.removeEventListener('pointermove', this.onMove)
    this.stageTarget.removeEventListener('pointerup', this.onEnd)
    this.stageTarget.removeEventListener('pointercancel', this.onEnd)
    if (d?.moved) saveLayout(this.roundKeyValue, this.templateId, this.boxes)
  }

  // Puts every box back where the Template has it.
  resetLayout() {
    clearLayout(this.roundKeyValue, this.templateId)
    this.boxes = this.template.boxes.map((box) => ({ ...box }))
    this.selected = null
    this.renderStage()
    this.redraw()
  }

  // At zero the Template on screen goes in as it is, blank or not, unless the Player already submitted.
  armAutoSubmit() {
    const ms = msUntilZero(this.deadlineValue, this.serverNowValue, this.connectedAt, Date.now())
    if (ms !== null) this.autoTimer = setTimeout(() => this.submit(), ms)
  }

  async submit() {
    if (this.busy || this.submittedMeme || !this.images?.length) return
    this.busy = true
    this.submitButtonTarget.disabled = true
    this.errorTarget.hidden = true
    // Capture what is on screen now: the Player may keep editing while the upload runs.
    const { templateId, captions, boxCount } = { templateId: this.templateId, captions: [...this.captions],
                                                  boxCount: this.template.boxes.length }
    if (this.drag) this.pointerEnd()
    this.select(null)
    let blob
    try {
      this.redraw({ outlines: false })
      blob = await this.bake()
      const signedId = await this.upload(blob)
      await this.post(memeBody(signedId, templateId, captions, boxCount))
      this.showSubmitted(blob)
    } catch (error) {
      console.error('Meme submit failed', error)
      this.errorTarget.textContent = failureMessage(error)
      this.errorTarget.hidden = false
      this.submitButtonTarget.disabled = false
      this.redraw()
    } finally {
      this.busy = false
    }
  }

  // Same canvas as the preview. toBlob can throw SecurityError (tainted canvas) or hand back null.
  bake() {
    return new Promise((resolve, reject) => {
      try {
        this.canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The image could not be made'))), 'image/png')
      } catch (error) {
        reject(error)
      }
    })
  }

  upload(blob) {
    const file = new File([blob], 'meme.png', { type: 'image/png' })
    return new Promise((resolve, reject) => {
      new DirectUpload(file, this.directUploadUrlValue).create((error, uploaded) => {
        if (error) reject(new Error(`Direct upload failed: ${error}`))
        else resolve(uploaded.signed_id)
      })
    })
  }

  async post(body) {
    const csrf = document.querySelector('meta[name="csrf-token"]')?.content
    const response = await fetch(this.submitUrlValue, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-Token': csrf },
      body: JSON.stringify(body),
    })
    if (response.ok) return
    const json = await response.json().catch(() => ({}))
    throw Object.assign(new Error(`Submit failed (${response.status})`), { serverErrors: json.errors })
  }

  showSubmitted(blob) {
    this.submittedMeme = true
    clearOtherDrafts()
    clearTimeout(this.autoTimer)
    this.submittedImageTarget.src = URL.createObjectURL(blob)
    this.bodyTarget.hidden = true
    this.submittedTarget.hidden = false
  }

  disconnect() {
    cancelAnimationFrame(this.frame)
    clearTimeout(this.autoTimer)
  }
}
