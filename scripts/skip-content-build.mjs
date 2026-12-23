/**
 * Decides whether Netlify needs to build at all. Netlify runs this as the
 * `ignore` command: exit 0 means "nothing to do, skip the build", any other
 * exit means "build".
 *
 * A save in /admin is a commit to content/ or public/uploads/, and the live
 * site now reads both of those from the repository at runtime — so rebuilding
 * for one would spend build minutes to publish something the site can already
 * see. Those commits are skipped.
 *
 * Two kinds of content change are NOT skipped, because the running site cannot
 * absorb them on its own:
 *
 *   - a project file added or removed, since the content API is told which
 *     files exist by a manifest written at build time;
 *   - anything outside content/ and public/uploads/, which is code.
 *
 * Deciding from the names in the diff, and defaulting to building whenever the
 * diff cannot be read, means the failure mode is a wasted build rather than a
 * change that never ships.
 */
import { execSync } from 'node:child_process'

const BUILD = 1
const SKIP = 0

const finish = (code, reason) => {
  console.log(reason)
  process.exit(code)
}

// CACHED_COMMIT_REF is the commit of the last successful build; HEAD is this
// one. Netlify sets both for git-triggered builds.
const previous = process.env.CACHED_COMMIT_REF
const current = process.env.COMMIT_REF || 'HEAD'

if (!previous) finish(BUILD, '• No previous build to compare against — building')

let changed
try {
  changed = execSync(`git diff --name-status ${previous} ${current}`, { encoding: 'utf8' })
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [status, ...paths] = line.split(/\s+/)
      // A rename reports both names; the destination is what matters here.
      return { status: status[0], path: paths[paths.length - 1] }
    })
} catch (error) {
  finish(BUILD, `• Could not read the diff (${error.message.split('\n')[0]}) — building`)
}

if (!changed.length) finish(BUILD, '• Empty diff — building')

const servedLive = (path) =>
  (path.startsWith('content/') && path.endsWith('.yml')) || path.startsWith('public/uploads/')

const addsOrRemovesAProject = ({ status, path }) =>
  path.startsWith('content/projects/') && status !== 'M'

const mustBuild = changed.filter((file) => !servedLive(file.path) || addsOrRemovesAProject(file))

if (mustBuild.length) {
  const names = mustBuild.slice(0, 5).map((f) => f.path)
  const more = mustBuild.length > names.length ? ` (+${mustBuild.length - names.length} more)` : ''
  finish(BUILD, `• Building — ${names.join(', ')}${more}`)
}

finish(
  SKIP,
  `✓ Skipping the build — ${changed.length} content file(s) changed, which the live ` +
    `site reads from the repository. Nothing here needs deploying.`
)
