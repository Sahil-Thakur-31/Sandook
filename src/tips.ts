// Gharbook's own hover hints. They read the ordinary title attribute, and hold it back while the pointer is there so the browser shows none of its own.
let tip: HTMLDivElement | null = null, on: HTMLElement | null = null, text = '', timer = 0, watch = 0, held = false
const hide = () => {
  clearTimeout(timer); clearInterval(watch); if (on && held && !on.hasAttribute('title')) on.setAttribute('title', text)
  on = null; held = false; if (tip?.matches(':popover-open')) tip.hidePopover()
}
function show() {
  if (!on?.isConnected) return hide()
  if (!tip) { tip = document.createElement('div'); tip.className = 'hint'; tip.popover = 'manual'; tip.setAttribute('role', 'tooltip'); document.body.append(tip) }
  tip.textContent = text; tip.showPopover()
  // No event tells when a button is replaced or slides away under a resting pointer, so look.
  watch = window.setInterval(() => { if (!on?.isConnected || !on.matches(':hover, :focus-visible')) hide() }, 150)
  const a = on.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight, up = a.bottom + h + 14 > innerHeight
  tip.dataset.up = String(up); tip.style.left = `${Math.max(8, Math.min(a.left + a.width / 2 - w / 2, innerWidth - w - 8))}px`; tip.style.top = `${up ? a.top - h - 8 : a.bottom + 8}px`
}
const take = (el: HTMLElement, hold: boolean) => {
  if (el === on) return
  hide(); text = el.getAttribute('title') ?? ''; if (!text) return
  on = el; held = hold; if (hold) el.removeAttribute('title'); timer = window.setTimeout(show, 380)
}
const titled = (t: EventTarget | null) => t instanceof Element ? t.closest<HTMLElement>('[title]:not(iframe)') : null
addEventListener('pointerover', e => { if (e.pointerType !== 'mouse') return; if (on?.contains(e.target as Node)) return; const el = titled(e.target); if (el) take(el, true); else hide() })
addEventListener('focusin', e => { const el = titled(e.target); if (el?.matches(':focus-visible')) take(el, false) })
addEventListener('focusout', hide)
for (const k of ['pointerdown', 'keydown', 'hashchange', 'blur'] as const) addEventListener(k, hide, true)
addEventListener('scroll', hide, true)
document.addEventListener('pointerleave', hide)
