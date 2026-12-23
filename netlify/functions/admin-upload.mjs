/**
 * Putting a picture into the repository.
 *
 * The browser sends the file already encoded; this commits it under
 * public/uploads/ and hands back the path the content should point at. The
 * running site can show it straight away even before the next deploy — see
 * src/lib/liveAssets.js.
 */
import { isSignedIn, refuse, json } from './lib/auth.mjs'
import { putFile, getFile, canWrite } from './lib/repo.mjs'

const FOLDERS = new Set(['general', 'profile', 'projects'])
const MAX_BYTES = 8 * 1024 * 1024

/** Keeps a filename to something safe and recognisable. */
const tidyName = (name) =>
  String(name || 'file')
    .toLowerCase()
    .replace(/[^a-z0-9.-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(-80) || 'file'

export default async (request) => {
  if (!isSignedIn(request)) return refuse()
  if (request.method !== 'POST') return json({ error: 'method not allowed' }, 405)
  if (!canWrite()) {
    return json({ error: 'This site has no GITHUB_TOKEN set, so it cannot upload. Add it in Netlify.' }, 503)
  }

  let body
  try {
    body = await request.json()
  } catch {
    return json({ error: 'bad request' }, 400)
  }

  const folder = FOLDERS.has(body?.folder) ? body.folder : 'general'
  const base64 = String(body?.data || '').split(',').pop() || ''
  if (!base64) return json({ error: 'no file' }, 400)

  const bytes = Math.floor((base64.length * 3) / 4)
  if (bytes > MAX_BYTES) {
    return json({ error: `That file is ${(bytes / 1048576).toFixed(1)} MB; the limit is 8 MB.` }, 413)
  }

  let name = tidyName(body?.name)
  if (!/\.(png|jpe?g|gif|webp|svg|pdf)$/.test(name)) {
    return json({ error: 'Only images and PDFs can be uploaded.' }, 415)
  }

  const path = `public/uploads/${folder}/${name}`

  try {
    // Never silently replace a different picture that happens to share a name.
    const existing = await getFile(path)
    if (existing.exists) {
      const dot = name.lastIndexOf('.')
      name = `${name.slice(0, dot)}-${Date.now().toString(36)}${name.slice(dot)}`
    }
    const finalPath = `public/uploads/${folder}/${name}`

    await putFile({
      path: finalPath,
      content: base64,
      isBase64: true,
      sha: null,
      message: `Upload ${name}`
    })

    return json({ ok: true, path: `/uploads/${folder}/${name}` })
  } catch (error) {
    return json({ error: error.message || 'could not upload' }, error.status || 502)
  }
}

export const config = { path: '/api/admin/upload' }
