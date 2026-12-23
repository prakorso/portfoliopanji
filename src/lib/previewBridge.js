/**
 * Lets the admin drive this page while it sits in the admin's preview pane.
 *
 * The preview is the real site — these same components, this same CSS — handed
 * the draft the editor is typing instead of the content the repository holds.
 * That is the point: a preview written as a separate approximation of the site
 * drifts from it, and a preview that has drifted is worse than none, because it
 * is trusted. There is nothing here to keep in step.
 *
 * Nothing in this file runs for a reader of the site: a page that is not inside
 * a same-origin frame never installs a listener.
 */
import { applyContent } from '../content/index.js'

const CHANNEL = 'portfolio-preview'

/** True only inside a frame on this same origin — i.e. the admin's pane. */
function framedByAdmin() {
  try {
    return window.parent !== window && window.parent.location.origin === window.location.origin
  } catch {
    // Reading a cross-origin parent's location throws, which answers the question.
    return false
  }
}

/* ------------------------------------------------------- finding a thing */

const norm = (text) => String(text ?? '').replace(/\s+/g, ' ').trim().toLowerCase()

/**
 * The element whose own text is this value.
 *
 * Deepest wins: a heading's text is also its section's text, and pointing at
 * the whole section would not answer "which one is this?".
 */
function findByText(value) {
  const needle = norm(value)
  if (needle.length < 3) return null

  const candidates = document.querySelectorAll(
    'h1,h2,h3,h4,h5,h6,p,li,a,span,strong,em,figcaption,td,th,blockquote,dt,dd,button'
  )

  let exact = null
  let partial = null
  for (const el of candidates) {
    const text = norm(el.textContent)
    if (!text) continue
    if (text === needle) {
      if (!exact || exact.contains(el)) exact = el
    } else if (!exact && text.includes(needle) && text.length < needle.length * 3) {
      if (!partial || partial.contains(el)) partial = el
    }
  }
  return exact || partial
}

/** The element showing this image, for a field that holds a path. */
function findByImage(value) {
  const path = String(value ?? '').trim()
  if (!path || !path.startsWith('/')) return null
  for (const img of document.images) {
    if (new URL(img.currentSrc || img.src, location.href).pathname.endsWith(path)) return img
  }
  return null
}

/* ----------------------------------------------------------- highlighting */

let marker = null
let clearTimer = 0

function ensureMarker() {
  if (marker) return marker
  marker = document.createElement('div')
  marker.setAttribute('data-preview-marker', '')
  Object.assign(marker.style, {
    position: 'absolute',
    pointerEvents: 'none',
    zIndex: '2147483646',
    border: '2px solid #38bdf8',
    borderRadius: '6px',
    boxShadow: '0 0 0 4px rgba(56, 189, 248, 0.18)',
    transition: 'opacity 180ms ease',
    opacity: '0'
  })
  document.body.appendChild(marker)
  return marker
}

function highlight(el) {
  const box = ensureMarker()
  const rect = el.getBoundingClientRect()
  const pad = 4
  Object.assign(box.style, {
    top: `${rect.top + window.scrollY - pad}px`,
    left: `${rect.left + window.scrollX - pad}px`,
    width: `${rect.width + pad * 2}px`,
    height: `${rect.height + pad * 2}px`,
    opacity: '1'
  })
  clearTimeout(clearTimer)
  clearTimer = setTimeout(() => {
    box.style.opacity = '0'
  }, 4000)
}

const hideMarker = () => {
  if (marker) marker.style.opacity = '0'
}

/* -------------------------------------------------------------- the bridge */

export function installPreviewBridge(onContent) {
  if (!framedByAdmin()) return

  document.documentElement.setAttribute('data-preview', '')
  // A preview that animates things into view hides what you are looking at.
  const style = document.createElement('style')
  style.textContent =
    '[data-preview] .reveal,[data-preview] [data-reveal]{opacity:1!important;transform:none!important}'
  document.head.appendChild(style)

  window.addEventListener('message', (event) => {
    if (event.origin !== window.location.origin) return
    const msg = event.data
    if (!msg || msg.channel !== CHANNEL) return

    // The pane may have finished loading before this listener existed, so it
    // asks as well as being told. Either order has to work, or the preview
    // silently stops responding.
    if (msg.type === 'hello') {
      window.parent.postMessage({ channel: CHANNEL, type: 'ready' }, window.location.origin)
      return
    }

    if (msg.type === 'content' && msg.content) {
      // The page is about to be redrawn, so where the marker sits no longer
      // means anything until the next time a field asks to be pointed at.
      hideMarker()
      applyContent(msg.content)
      onContent()
      return
    }

    if (msg.type === 'locate') {
      // The content it belongs to may have only just been applied, so look
      // after the browser has painted it.
      requestAnimationFrame(() => {
        const el = findByImage(msg.value) || findByText(msg.value)
        if (!el) {
          hideMarker()
          const section = msg.section && document.getElementById(msg.section)
          if (section) section.scrollIntoView({ behavior: 'smooth', block: 'start' })
          window.parent.postMessage({ channel: CHANNEL, type: 'located', found: false }, window.location.origin)
          return
        }
        el.scrollIntoView({ behavior: 'smooth', block: 'center' })
        highlight(el)
        window.parent.postMessage({ channel: CHANNEL, type: 'located', found: true }, window.location.origin)
      })
    }
  })

  // Deliberately not hidden on scroll. The marker is positioned in document
  // coordinates, so it stays glued to its element — and scrolling to that
  // element is exactly what pointing at it does, so hiding on scroll would
  // erase the highlight a moment after drawing it.
  window.addEventListener('resize', hideMarker, { passive: true })

  window.parent.postMessage({ channel: CHANNEL, type: 'ready' }, window.location.origin)
}

export const PREVIEW_CHANNEL = CHANNEL
