/**
 * Saving an edit: one content file per request, committed to the repository.
 *
 * The admin sends a whole page or project object; this merges it over what the
 * file already holds, so a field the form does not know about survives, and
 * commits the result. Decap's commit wording is kept so the history reads as
 * one continuous story rather than splitting at the day the CMS changed.
 */
import { isSignedIn, refuse, json } from './lib/auth.mjs'
import { getFile, putFile, deleteFile, canWrite } from './lib/repo.mjs'
import { applyEdit } from './lib/yamlFile.mjs'

/** Only these shapes of path can ever be written. */
const PAGE = /^[a-z0-9-]+$/
const PROJECT_FILE = /^[a-z0-9][a-z0-9-]*\.yml$/

export default async (request) => {
  if (!isSignedIn(request)) return refuse()
  if (request.method !== 'POST') return json({ error: 'method not allowed' }, 405)
  if (!canWrite()) {
    return json({ error: 'This site has no GITHUB_TOKEN set, so it cannot save. Add it in Netlify.' }, 503)
  }

  let body
  try {
    body = await request.json()
  } catch {
    return json({ error: 'bad request' }, 400)
  }

  const { kind, name, data, action = 'save' } = body ?? {}

  let path
  let label
  if (kind === 'page' && PAGE.test(String(name))) {
    path = `content/${name}.yml`
    label = `Page “${name}”`
  } else if (kind === 'project' && PROJECT_FILE.test(String(name))) {
    path = `content/projects/${name}`
    label = `Project “${String(name).replace(/\.yml$/, '')}”`
  } else {
    return json({ error: 'unknown thing to save' }, 400)
  }

  try {
    const current = await getFile(path)

    if (action === 'delete') {
      if (kind !== 'project') return json({ error: 'only a project can be deleted' }, 400)
      if (!current.exists) return json({ error: 'that project is already gone' }, 404)
      await deleteFile({ path, sha: current.sha, message: `Delete ${label}` })
      return json({ ok: true, deleted: true })
    }

    if (!data || typeof data !== 'object') return json({ error: 'nothing to save' }, 400)

    const text = applyEdit(current.text, data)
    if (current.exists && text.trim() === current.text.trim()) {
      // Nothing actually moved. Committing would add an empty change to the
      // history and, worse, cost a deploy decision for no reason.
      return json({ ok: true, unchanged: true })
    }

    const result = await putFile({
      path,
      content: text,
      sha: current.sha,
      message: `${current.exists ? 'Update' : 'Create'} ${label}`
    })

    return json({ ok: true, commit: result?.commit?.sha ?? null })
  } catch (error) {
    return json({ error: error.message || 'could not save' }, error.status || 502)
  }
}

export const config = { path: '/api/admin/save' }
