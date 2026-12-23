/**
 * Who is allowed to write to the site.
 *
 * The owner signs in with a password and gets a signed cookie; every endpoint
 * that changes anything checks that cookie before doing a thing. The password
 * lives in Netlify's environment, never in the repository and never in
 * anything the browser receives.
 *
 * The key that signs the cookie is derived from that password rather than
 * stored beside it, so there is only one secret to keep and it is the one the
 * owner already chose. scrypt is what makes that safe: a stolen cookie reveals
 * a signature, and deriving the key slowly is what stops that signature from
 * being a cheap offline guessing game against the password.
 *
 * Nothing here can be reached from the browser except through the endpoints
 * that import it — this file sits in a subdirectory precisely so Netlify does
 * not publish it as a function of its own.
 */
import { createHmac, timingSafeEqual, randomBytes, scryptSync } from 'node:crypto'

const COOKIE = 'portfolio_admin'
const MAX_AGE_SECONDS = 60 * 60 * 12

const b64url = (buf) => Buffer.from(buf).toString('base64url')

/** Compares without letting the time taken reveal how much matched. */
function matches(a, b) {
  const left = Buffer.from(String(a ?? ''), 'utf8')
  const right = Buffer.from(String(b ?? ''), 'utf8')
  // timingSafeEqual throws on a length mismatch, which would itself leak the
  // length, so both sides are hashed to a fixed width first.
  const h = (buf) => createHmac('sha256', 'compare').update(buf).digest()
  return timingSafeEqual(h(left), h(right))
}

const password = () => process.env.ADMIN_PASSWORD || ''

// Deriving costs real time by design, so each warm instance does it once.
let cachedFor = null
let cachedKey = null

function secret() {
  // An explicitly set key wins, for anyone who would rather keep the two apart.
  if (process.env.ADMIN_SESSION_SECRET) return process.env.ADMIN_SESSION_SECRET

  const pw = password()
  if (!pw) return ''
  if (cachedFor !== pw) {
    cachedKey = scryptSync(pw, 'portfolio-admin-session', 32).toString('base64')
    cachedFor = pw
  }
  return cachedKey
}

/** True when the site has been given everything it needs to allow a sign-in. */
export const isConfigured = () => Boolean(password())

export function checkPassword(candidate) {
  if (!isConfigured()) return false
  return matches(candidate, password())
}

/* ------------------------------------------------------------------ tokens */

const sign = (payload) => b64url(createHmac('sha256', secret()).update(payload).digest())

export function issueToken() {
  const body = b64url(JSON.stringify({ exp: Date.now() + MAX_AGE_SECONDS * 1000, n: b64url(randomBytes(9)) }))
  return `${body}.${sign(body)}`
}

export function tokenIsValid(token) {
  if (!secret() || typeof token !== 'string') return false
  const [body, signature] = token.split('.')
  if (!body || !signature) return false
  if (!matches(signature, sign(body))) return false
  try {
    const { exp } = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'))
    return typeof exp === 'number' && exp > Date.now()
  } catch {
    return false
  }
}

/* ----------------------------------------------------------------- cookies */

export const sessionCookie = (token) =>
  `${COOKIE}=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${MAX_AGE_SECONDS}`

export const clearedCookie = () =>
  `${COOKIE}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`

export function readToken(request) {
  const raw = request.headers.get('cookie') || ''
  for (const part of raw.split(';')) {
    const [name, ...rest] = part.trim().split('=')
    if (name === COOKIE) return rest.join('=')
  }
  return ''
}

export const isSignedIn = (request) => tokenIsValid(readToken(request))

/* ------------------------------------------------------------------ replies */

export const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers }
  })

/** The one refusal every write endpoint gives, so none of them invent its own. */
export const refuse = () => json({ error: 'not signed in' }, 401)
