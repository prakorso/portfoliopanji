/**
 * Serves the current content of the repository as one JSON document.
 *
 * This is what lets an edit in /admin reach the live site without a rebuild.
 * Decap commits the YAML to GitHub; this reads those files straight from
 * GitHub's raw CDN and hands the browser the result, so the only thing a deploy
 * is still needed for is a change to the code itself.
 *
 * It takes no input. The list of files comes from a manifest written at build
 * time (scripts/build-content-manifest.mjs), which keeps a caller from asking
 * for arbitrary paths, and is correct because adding or removing a project is
 * precisely the change that is never skipped by the build filter.
 *
 * Cached at Netlify's edge, so GitHub is asked at most once a minute no matter
 * how many people are reading the site.
 */
import { parse } from 'yaml'
import manifest from './content-manifest.json' with { type: 'json' }

const REPO = process.env.CONTENT_REPO || 'prakorso/portfoliopanji'
const BRANCH = process.env.CONTENT_BRANCH || 'main'
const RAW = `https://raw.githubusercontent.com/${REPO}/${BRANCH}`

/** One file, parsed. A file that fails resolves to null and is left out. */
async function readYaml(path) {
  try {
    const res = await fetch(`${RAW}/${path}`, {
      headers: { Accept: 'text/plain' },
      signal: AbortSignal.timeout(6000)
    })
    if (!res.ok) return null
    return parse(await res.text()) ?? null
  } catch {
    return null
  }
}

export default async function handler() {
  const pages = manifest.pages ?? []
  const files = manifest.projects ?? []

  const [pageResults, projectResults] = await Promise.all([
    Promise.all(pages.map((name) => readYaml(`content/${name}.yml`))),
    Promise.all(files.map((file) => readYaml(`content/projects/${file}`)))
  ])

  const content = {}
  pages.forEach((name, i) => {
    if (pageResults[i]) content[name] = pageResults[i]
  })

  content.projects = projectResults
    .map((data, i) => (data ? { ...data, __file: files[i] } : null))
    .filter(Boolean)

  // Where an upload lives when it has been committed but not yet deployed.
  // Decap writes images into public/uploads/, and a skipped build means the CDN
  // has not seen them; the page uses this only as a fallback for one that 404s.
  content.__assets = `${RAW}/public`

  // Nothing came back at all — say so rather than handing the page an empty
  // site, which the browser would otherwise apply over good baked content.
  const got = Object.keys(content).length - 1 + content.projects.length
  if (got === 0) {
    return new Response(JSON.stringify({ error: 'content unavailable' }), {
      status: 502,
      headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }
    })
  }

  return new Response(JSON.stringify(content), {
    status: 200,
    headers: {
      'content-type': 'application/json',
      // Fresh within a minute, and the edge keeps serving the last good copy
      // while it fetches a new one, so a reader never waits on GitHub.
      'cache-control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=600'
    }
  })
}

export const config = { path: '/api/content' }
