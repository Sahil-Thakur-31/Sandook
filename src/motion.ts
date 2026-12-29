// Movement that CSS alone cannot do: things that leave, lists that reorder, numbers that count, pages that change.
// Everything here does nothing when the device asks for reduced motion.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'

export const still = () => document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches
/** A phone, upright or sideways. The same rule as in styles.css. */
export const NARROW = matchMedia('(max-width: 820px), (max-height: 500px) and (pointer: coarse)')
export const narrow = () => NARROW.matches
const OUT = 'cubic-bezier(.2, .8, .2, 1)', IN = 'cubic-bezier(.5, 0, .8, .4)'

/** A picture of an element, left on the page for a moment while the real one is already gone. */
function shadowOf(el: HTMLElement, at: { left: number; top: number; width: number; height: number }) {
  const g = document.createElement('div'), copy = el.cloneNode(true) as HTMLElement
  g.className = `${el.className} ghost`; g.inert = true; g.setAttribute('aria-hidden', 'true')
  if (el.dataset.area) g.dataset.area = el.dataset.area
  g.append(...copy.childNodes)
  for (const x of g.querySelectorAll('iframe, video')) x.remove()
  for (const x of g.querySelectorAll('[id]')) x.removeAttribute('id')
  Object.assign(g.style, { left: `${at.left}px`, top: `${at.top}px`, width: `${at.width}px`, height: `${at.height}px` })
  return g
}
const SCROLLS = '.dialog-body, .picklist, .wheel, .years'
/** Puts a picture above any open dialog, with its scrolled parts where they were. */
function raise(g: HTMLElement, from: HTMLElement) {
  document.querySelector('.app')?.append(g); g.popover = 'manual'; g.showPopover()
  const old = from.querySelectorAll(SCROLLS); g.querySelectorAll(SCROLLS).forEach((x, i) => { x.scrollTop = old[i]?.scrollTop ?? 0 })
}
const play = (el: Element, frames: Keyframe[], ms: number, easing: string, after?: () => void) => {
  const a = el.animate(frames, { duration: ms, easing, fill: 'forwards' })
  if (after) { a.onfinish = after; a.oncancel = after }
}

/** Sends a dialog off: down and out on a phone, back and away on a larger screen. */
export function leaveDialog(d: HTMLDialogElement) {
  if (still() || !d.open) return
  const r = d.getBoundingClientRect(), g = shadowOf(d, r), veil = document.createElement('div')
  g.classList.add('sheet'); veil.className = 'veil'; veil.inert = true
  raise(veil, veil); raise(g, d)
  play(veil, [{ opacity: 1 }, { opacity: 0 }], 220, 'ease-out', () => veil.remove())
  play(g, narrow() ? [{ transform: 'none' }, { transform: `translateY(${innerHeight - r.top + 20}px)` }] : [{ transform: 'none', opacity: 1 }, { transform: 'translateY(8px) scale(.97)', opacity: 0 }], narrow() ? 240 : 160, narrow() ? IN : 'ease-in', () => g.remove())
}
export function leavePop(p: HTMLElement) {
  if (still()) return
  const g = shadowOf(p, p.getBoundingClientRect()); raise(g, p)
  play(g, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.97)' }], 130, 'ease-out', () => g.remove())
}
export function leaveToast(t: HTMLElement) {
  if (still()) return
  const g = shadowOf(t, t.getBoundingClientRect()); document.querySelector('.app')?.append(g)
  play(g, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(14px) scale(.96)' }], 200, 'ease-in', () => g.remove())
}

/** Give the container this ref and each item `data-flip={id}`: items glide to new places, and removed ones fade out. */
export function useFlip<T extends HTMLElement>() {
  const ref = useRef<T>(null), was = useRef(new Map<string, { el: HTMLElement; list: HTMLElement; x: number; y: number; w: number; h: number }>())
  useLayoutEffect(() => {
    const box = ref.current, now: typeof was.current = new Map(), old = was.current
    // Places are measured from the list itself. Otherwise they count from whichever parent happens to be moving.
    if (box) box.style.position = 'relative'
    if (box) for (const el of box.querySelectorAll<HTMLElement>('[data-flip]')) now.set(el.dataset.flip!, { el, list: el.parentElement!, x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight })
    was.current = now
    if (!box || !old.size || still()) return
    for (const [k, n] of now) { const o = old.get(k); if (!o) continue; const dx = o.x - n.x, dy = o.y - n.y; if (n.el !== o.el) for (const a of n.el.getAnimations()) if (a instanceof CSSAnimation) a.cancel() // It moved; it did not arrive.
      if (dx || dy) n.el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 420, easing: OUT }) }
    const gone = [...old].filter(([k]) => !now.has(k)), b = box.getBoundingClientRect()
    if (gone.length < 5) for (const [, o] of gone) {
      // Kept inside a copy of its list, because that is where its styles come from.
      const g = o.list.cloneNode(false) as HTMLElement; g.classList.add('ghost'); g.inert = true; g.append(o.el.cloneNode(true))
      Object.assign(g.style, { left: `${b.left + o.x}px`, top: `${b.top + o.y}px`, width: `${o.w}px`, display: 'block' }); document.querySelector('.app')?.append(g)
      play(g, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(36px) scale(.98)' }], 240, 'ease-out', () => g.remove())
    }
  })
  return ref
}

/** Counts up to n the first time it is seen, and on from the old value after that. */
export function useCount(n: number) {
  const [v, setV] = useState(() => still() ? n : 0), from = useRef(v)
  useEffect(() => {
    const a = from.current; if (a === n) { setV(n); return }
    if (still()) { from.current = n; setV(n); return }
    const t0 = performance.now(), ms = 900; let id = 0
    const step = (t: number) => { const p = Math.min(1, Math.max(0, (t - t0) / ms)), x = a + (n - a) * (1 - (1 - p) ** 4); from.current = p < 1 ? x : n; setV(from.current); if (p < 1) id = requestAnimationFrame(step) }
    id = requestAnimationFrame(step)
    // Frames stop while the page is in the background; the right number must still arrive.
    const end = setTimeout(() => { cancelAnimationFrame(id); from.current = n; setV(n) }, ms + 150)
    return () => { cancelAnimationFrame(id); clearTimeout(end) }
  }, [n])
  return v
}

/** True once the element has come into view, so a chart draws itself when it is looked at. */
export function useSeen<T extends Element>() {
  const ref = useRef<T>(null), [seen, setSeen] = useState(false)
  useEffect(() => { const o = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) { setSeen(true); o.disconnect() } }, { threshold: 0.2 }); if (ref.current) o.observe(ref.current); return () => o.disconnect() }, [])
  return [ref, seen] as const
}

let px = 0, py = 0
addEventListener('pointerdown', e => { px = e.clientX; py = e.clientY }, { capture: true, passive: true })
/** Answer-sheet bubbles fly out from the last place touched. For finishing something. */
export function celebrate() {
  if (still()) return
  const box = document.createElement('div'); box.className = 'burst'; box.inert = true; box.style.left = `${px || innerWidth / 2}px`; box.style.top = `${py || innerHeight / 2}px`
  const n = 18; let left = n
  for (let i = 0; i < n; i++) {
    const b = document.createElement('i'), a = (i / n) * Math.PI * 2 + Math.random() * .5, d = 46 + Math.random() * 78, x = Math.cos(a) * d, y = Math.sin(a) * d
    b.className = `c${i % 5} ${i % 2 ? 'ring' : ''}`; box.append(b)
    b.animate([{ transform: 'translate(0, 0) scale(.2)', opacity: 1 }, { transform: `translate(${x}px, ${y - 22}px) scale(1)`, opacity: 1, offset: .45 }, { transform: `translate(${x * 1.15}px, ${y + 70}px) scale(.3)`, opacity: 0 }], { duration: 850 + Math.random() * 350, easing: 'cubic-bezier(.15, .75, .4, 1)', fill: 'both' }).onfinish = () => { if (!--left) box.remove() }
  }
  document.body.append(box)
}

/** Changes the page. Going deeper slides one way and coming back the other; a record's icon travels between its row and its page. */
export function turnPage(from: string, to: string, kind: 'forward' | 'back' | 'side', swap: () => void) {
  document.documentElement.dataset.nav = kind
  if (still() || !document.startViewTransition) { flushSync(swap); return }
  const onRecord = () => !!document.querySelector('.record-tile'), rowTile = (p: string) => p.startsWith('r/') ? [...document.querySelectorAll('main a[href]')].find(a => a.getAttribute('href') === '#/' + p)?.querySelector<HTMLElement>('.tile') ?? null : null
  const name = (el: HTMLElement | null, s: string) => { if (el) el.style.viewTransitionName = s }
  if (!onRecord()) name(rowTile(to), 'record')
  let back: HTMLElement | null = null
  const t = document.startViewTransition(() => { flushSync(swap); if (!onRecord()) name(back = rowTile(from), 'record') })
  // A second tap replaces a transition that is still running. That is fine: the page has changed either way.
  t.ready.catch(() => {}); t.finished.catch(() => {}).finally(() => name(back, ''))
}
