/**
 * Signing in and out, and saying whether the caller already is.
 *
 * Three small jobs on one endpoint because they share everything: GET reports
 * the current state, POST signs in, DELETE signs out.
 */
import {
  checkPassword, isConfigured, issueToken, isSignedIn, sessionCookie, clearedCookie, json
} from './lib/auth.mjs'

export default async (request) => {
  if (request.method === 'GET') {
    return json({ signedIn: isSignedIn(request), configured: isConfigured() })
  }

  if (request.method === 'DELETE') {
    return json({ signedIn: false }, 200, { 'set-cookie': clearedCookie() })
  }

  if (request.method !== 'POST') return json({ error: 'method not allowed' }, 405)

  if (!isConfigured()) {
    return json(
      { error: 'This site has no admin password set yet. Add ADMIN_PASSWORD and ADMIN_SESSION_SECRET in Netlify.' },
      503
    )
  }

  let password = ''
  try {
    ({ password } = await request.json())
  } catch {
    return json({ error: 'bad request' }, 400)
  }

  if (!checkPassword(password)) {
    // Deliberately slow and deliberately vague: a wrong password should not be
    // quick to test in bulk, and should not say which part was wrong.
    await new Promise((resolve) => setTimeout(resolve, 600))
    return json({ error: 'Wrong password.' }, 401)
  }

  return json({ signedIn: true }, 200, { 'set-cookie': sessionCookie(issueToken()) })
}

export const config = { path: '/api/admin/session' }
