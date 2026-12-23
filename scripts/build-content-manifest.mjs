/**
 * Writes the list of content files for netlify/functions/content.mjs.
 *
 * The function serves whatever this names, which is how it can refuse arbitrary
 * paths: it never takes a filename from a caller. The list is a build artifact
 * rather than a directory read because a function cannot see the repository at
 * runtime — and it cannot go stale, since adding or removing a project is the
 * one content change that still triggers a build.
 */
import { readdirSync, writeFileSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const content = new URL('../content/', import.meta.url)
const functions = new URL('../netlify/functions/', import.meta.url)

const pages = readdirSync(content)
  .filter((f) => f.endsWith('.yml'))
  .map((f) => f.replace(/\.yml$/, ''))
  .sort()

const projects = readdirSync(new URL('projects/', content))
  .filter((f) => f.endsWith('.yml'))
  .sort()

mkdirSync(fileURLToPath(functions), { recursive: true })
writeFileSync(
  fileURLToPath(new URL('content-manifest.json', functions)),
  JSON.stringify({ pages, projects }, null, 2) + '\n'
)

console.log(`Content manifest — ${pages.length} pages, ${projects.length} projects`)
