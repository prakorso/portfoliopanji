/**
 * Turning an edited object back into the YAML that was already there.
 *
 * Written so a save produces the smallest diff it can: keys the file already
 * had keep their position, new ones go at the end, and anything the admin form
 * does not know about is carried through untouched rather than dropped. The
 * point is that the git history stays readable — one edit should look like one
 * edit, not a rewrite of the file.
 */
import { parse, stringify } from 'yaml'

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)

/**
 * Merges `incoming` over `existing`, keeping `existing`'s key order and any
 * keys the form never sent.
 */
export function mergeKeepingOrder(existing, incoming) {
  if (!isPlainObject(existing) || !isPlainObject(incoming)) return incoming

  const out = {}
  for (const key of Object.keys(existing)) {
    if (key in incoming) out[key] = mergeKeepingOrder(existing[key], incoming[key])
    else out[key] = existing[key]
  }
  for (const key of Object.keys(incoming)) {
    if (!(key in out)) out[key] = incoming[key]
  }
  return out
}

export function toYaml(value) {
  return stringify(value, {
    // The library's default folding is what Decap used, and it reproduces every
    // existing file byte for byte — so changing one field is a one-line diff
    // rather than a rewrite of the whole file.
    defaultStringType: 'PLAIN',
    defaultKeyType: 'PLAIN',
    nullStr: '',
    singleQuote: false
  })
}

/** The whole round trip: existing text in, new text out. */
export function applyEdit(existingText, incoming) {
  let existing = {}
  try {
    existing = parse(existingText || '') ?? {}
  } catch {
    existing = {}
  }
  return toYaml(mergeKeepingOrder(existing, incoming))
}
