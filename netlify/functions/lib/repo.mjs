/**
 * Reading and writing the content files in the repository.
 *
 * The owner never signs in to GitHub. A token stored in Netlify's environment
 * does the committing on their behalf, which is what lets the admin be an
 * ordinary password login while the content keeps its full git history.
 */
const REPO = process.env.CONTENT_REPO || 'prakorso/portfoliopanji'
const BRANCH = process.env.CONTENT_BRANCH || 'main'
const API = `https://api.github.com/repos/${REPO}/contents`

const token = () => process.env.GITHUB_TOKEN || ''
export const canWrite = () => Boolean(token())

const headers = () => ({
  Authorization: `Bearer ${token()}`,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  'User-Agent': 'portfolio-admin'
})

/** Paths are built here, never taken whole from a caller. */
const assertSafe = (path) => {
  if (!/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(path) || path.includes('..')) {
    throw new Error(`refusing an unsafe path: ${path}`)
  }
}

export async function getFile(path) {
  assertSafe(path)
  const res = await fetch(`${API}/${path}?ref=${encodeURIComponent(BRANCH)}`, { headers: headers() })
  if (res.status === 404) return { text: '', sha: null, exists: false }
  if (!res.ok) throw new Error(`GitHub said ${res.status} reading ${path}`)
  const body = await res.json()
  return {
    text: Buffer.from(body.content ?? '', 'base64').toString('utf8'),
    sha: body.sha,
    exists: true
  }
}

/**
 * Writes a file. `sha` must be the one the caller read, which is how GitHub
 * refuses a write built on a copy someone else has already replaced.
 */
export async function putFile({ path, content, sha, message, isBase64 = false }) {
  assertSafe(path)
  if (!canWrite()) throw new Error('No GITHUB_TOKEN is set on this site.')

  const res = await fetch(`${API}/${path}`, {
    method: 'PUT',
    headers: { ...headers(), 'content-type': 'application/json' },
    body: JSON.stringify({
      message,
      branch: BRANCH,
      content: isBase64 ? content : Buffer.from(content, 'utf8').toString('base64'),
      ...(sha ? { sha } : {})
    })
  })

  if (res.status === 409 || res.status === 422) {
    throw Object.assign(new Error('That file changed while you were editing it. Reload and try again.'), { status: 409 })
  }
  if (!res.ok) throw new Error(`GitHub said ${res.status} writing ${path}: ${(await res.text()).slice(0, 200)}`)
  return res.json()
}

export async function deleteFile({ path, sha, message }) {
  assertSafe(path)
  if (!canWrite()) throw new Error('No GITHUB_TOKEN is set on this site.')
  const res = await fetch(`${API}/${path}`, {
    method: 'DELETE',
    headers: { ...headers(), 'content-type': 'application/json' },
    body: JSON.stringify({ message, branch: BRANCH, sha })
  })
  if (!res.ok) throw new Error(`GitHub said ${res.status} deleting ${path}`)
  return res.json()
}
