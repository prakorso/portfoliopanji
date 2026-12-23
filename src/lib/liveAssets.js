/**
 * Lets a freshly uploaded image show up before it has been deployed.
 *
 * A save in /admin commits the picture to public/uploads/ and skips the build,
 * so for a little while the file exists in the repository but not on the CDN
 * and `/uploads/photo.jpg` is a 404. Rather than rewrite every src — which
 * would push all image traffic to GitHub, including the deployed ones that
 * Netlify serves perfectly well — this waits for the 404 and then retries that
 * one image against the repository.
 *
 * One listener in the capture phase covers every image on the page, including
 * ones React has not rendered yet, so no component has to know about any of it.
 */
let installed = false

export function installAssetFallback(base) {
  if (installed || !base || typeof document === 'undefined') return
  installed = true

  document.addEventListener(
    'error',
    (event) => {
      const el = event.target
      if (!el || el.tagName !== 'IMG' || el.dataset.assetRetried) return

      const src = el.getAttribute('src') || ''
      if (!src.startsWith('/uploads/')) return

      el.dataset.assetRetried = '1'
      el.src = base + src
    },
    true
  )
}

/** The same fallback for code that fetches rather than renders — the PDF. */
let assetBase = ''
export const setAssetBase = (base) => {
  assetBase = base || ''
}
export const assetFallbackUrl = (src) =>
  assetBase && typeof src === 'string' && src.startsWith('/uploads/') ? assetBase + src : ''
