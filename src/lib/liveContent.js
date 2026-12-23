/**
 * Pulls the current content of the repository into the running page.
 *
 * The bundle already carries a copy of the content from whenever the site was
 * last built. That paints immediately; this then asks /api/content what the
 * repository says now, and swaps it in if anything has moved. An edit published
 * in /admin therefore shows up on the live site without a deploy.
 *
 * Everything here fails quietly. If the request is slow, blocked, or the site
 * is running somewhere without the function, the baked copy simply stays — the
 * page is never worse off for having tried.
 */
import { applyContent, BAKED_CONTENT } from '../content/index.js'
import { installAssetFallback, setAssetBase } from './liveAssets.js'

const ENDPOINT = '/api/content'
const TIMEOUT_MS = 8000

/**
 * Compares by value: an identical payload must not cause a re-render.
 * `__assets` is routing, not content, and the baked copy has none — comparing
 * it would make every reply look like a change and remount on every load.
 */
const contentOnly = ({ __assets, ...rest } = {}) => rest
const same = (a, b) => JSON.stringify(contentOnly(a)) === JSON.stringify(contentOnly(b))

/**
 * Returns true when live content was fetched and differs from what is showing,
 * in which case it has already been applied and the caller should re-render.
 */
export async function refreshContent() {
  if (typeof fetch !== 'function') return false

  try {
    const res = await fetch(ENDPOINT, { signal: AbortSignal.timeout(TIMEOUT_MS) })
    if (!res.ok) return false

    const live = await res.json()
    // A reply that carries no pages is a failure wearing a 200; the baked copy
    // is better than an empty site.
    if (!live || typeof live !== 'object' || !live.homepage) return false

    // Pictures committed alongside this content may not be deployed yet. Armed
    // before the comparison below, so it is in place whatever that decides.
    installAssetFallback(live.__assets)
    setAssetBase(live.__assets)

    if (same(live, BAKED_CONTENT)) return false

    applyContent(live)
    return true
  } catch {
    return false
  }
}
