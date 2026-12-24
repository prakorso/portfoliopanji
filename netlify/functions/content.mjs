/**
 * Serves the current content of the repository as one JSON document.
 *
 * This is what lets an edit in /admin reach the live site without a rebuild.
 * Saving commits the YAML to GitHub; this reads those files back and hands the
 * browser the result, so the only thing a deploy is still needed for is a
 * change to the code itself.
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

/**
 * One file, as text.
 *
 * Read through the API rather than the raw CDN, because raw.githubusercontent
 * serves with max-age=300 from a shared cache: an edit saved in the admin could
 * sit behind a stale copy at whichever edge this function happens to ask, and
 * take five minutes to appear while the repository had it all along. Someone
 * who has just pressed Save and sees nothing change assumes saving is broken.
 *
 * The API is asked at most once a minute per file regardless of traffic,
 * because the reply this builds is itself cached at Netlify's edge.
 */
async function fetchText(path) {
  const token = process.env.GITHUB_TOKEN

  if (token) {
    try {
      const res = await fetch(
        `https://api.github.com/repos/${REPO}/contents/${path}?ref=${encodeURIComponent(BRANCH)}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/vnd.github.raw',
            'User-Agent': 'portfolio-content'
          },
          signal: AbortSignal.timeout(6000)
        }
      )
      if (res.ok) return res.text()
      // A 404 is an answer; anything else may be a bad token or a rate limit,
      // and the CDN below can still serve the site.
      if (res.status === 404) return null
    } catch {
      /* fall through */
    }
  }

  try {
    const res = await fetch(`${RAW}/${path}`, {
      headers: { Accept: 'text/plain' },
      signal: AbortSignal.timeout(6000)
    })
    return res.ok ? res.text() : null
  } catch {
    return null
  }
}

/** One file, parsed. A file that fails resolves to null and is left out. */
async function readYaml(path) {
  try {
    const text = await fetchText(path)
    return text === null ? null : parse(text) ?? null
  } catch {
    return null
  }
}

/**
 * Which project files exist right now.
 *
 * The manifest is what this build was told; a project created in the admin
 * since then is not in it. When a token is available — the same one the admin
 * writes with — the directory is listed instead, so a new project appears
 * without waiting for a deploy. The two are merged rather than swapped, so a
 * listing that fails costs nothing.
 */
async function projectFiles() {
  const known = manifest.projects ?? []
  const token = process.env.GITHUB_TOKEN
  if (!token) return known

  try {
    const res = await fetch(
      `https://api.github.com/repos/${REPO}/contents/content/projects?ref=${encodeURIComponent(BRANCH)}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'portfolio-content'
        },
        signal: AbortSignal.timeout(5000)
      }
    )
    if (!res.ok) return known
    const listed = (await res.json())
      .filter((entry) => entry.type === 'file' && entry.name.endsWith('.yml'))
      .map((entry) => entry.name)
    // A file the listing does not have has been deleted, so the listing wins
    // when it worked; the manifest only fills in if it did not.
    return listed.length ? listed : known
  } catch {
    return known
  }
}

export default async function handler() {
  const pages = manifest.pages ?? []
  const files = await projectFiles()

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
