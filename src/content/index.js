/**
 * Content loader.
 *
 * Reads the YAML files in /content — the same files Decap CMS edits at /admin —
 * and hands plain objects to the React components.
 *
 * The YAML is still bundled at build time, but only as the opening hand. What
 * ships is a baseline: the page paints from it instantly and keeps working if
 * nothing else loads. A moment later `applyContent` can replace it with the
 * current state of the repository, which is how a CMS edit reaches the live
 * site without a rebuild — see src/lib/liveContent.js.
 *
 * The exports are `let`, deliberately. ES module bindings are live, so a
 * component that imported `hero` sees the new object the next time it renders;
 * nothing has to thread content down through props.
 *
 * Components must never hardcode copy; they read it from here.
 */

import general from '../../content/general.yml'
import homepage from '../../content/homepage.yml'
import about from '../../content/about.yml'
import experience from '../../content/experience.yml'
import skills from '../../content/skills.yml'
import contact from '../../content/contact.yml'

const projectModules = import.meta.glob('../../content/projects/*.yml', { eager: true })

/** Fallback identity for a project file with no explicit slug. */
const slugFromPath = (path) => path.split('/').pop().replace(/\.ya?ml$/, '')

/** The file each project came from, which is what the content API asks for. */
const fileFromPath = (path) => path.split('/').pop()

const byOrder = (a, b) => (a.order ?? 999) - (b.order ?? 999)

/**
 * Orders by the `order` field, then by title, then by slug.
 *
 * The tie-breaks matter: two projects can easily share an `order` (the CMS
 * defaults every new one to 1), and without them the running order would fall
 * back to whatever sequence the bundler happened to hand us. That is not
 * something the editor can see or control, and it can change between builds.
 */
const byOrderThenName = (a, b) =>
  byOrder(a, b) ||
  String(a.title ?? '').localeCompare(String(b.title ?? '')) ||
  String(a.slug ?? '').localeCompare(String(b.slug ?? ''))

/**
 * A project counts as featured unless it says otherwise, matching the CMS
 * field's own default, so an entry saved before the toggle existed still shows.
 */
const isFeatured = (project) => project.featured !== false && project.featured !== 'false'

/* ------------------------------------------------------------------ exports */

export let projects
export let site
export let hero
export let stats
export let projectsSection
export let impact
export let aboutSection
export let disciplines
export let experienceSection
export let milestones
export let tools
export let framework
export let frameworkSteps
export let contactSection
export let featuredProjects

/**
 * The content files this build knows about, for the API to fetch fresh copies
 * of. Adding or removing a project changes this list, and that is exactly the
 * case the build is not skipped for — see scripts/skip-content-build.mjs.
 */
export const CONTENT_FILES = {
  pages: ['general', 'homepage', 'about', 'experience', 'skills', 'contact'],
  projects: Object.keys(projectModules).map(fileFromPath).sort()
}

/**
 * Swaps in a whole set of content. Shaped exactly like the bundled YAML, so the
 * baseline and the live copy go through identical code — there is no second
 * path that could drift.
 */
export function applyContent(raw) {
  const pages = raw ?? {}

  const homepageData = pages.homepage ?? {}
  const aboutData = pages.about ?? {}
  const experienceData = pages.experience ?? {}
  const skillsData = pages.skills ?? {}
  const generalData = pages.general ?? {}

  projects = (pages.projects ?? [])
    .filter(Boolean)
    .map((entry) => ({ ...entry, slug: entry.slug || entry.__file?.replace(/\.ya?ml$/, '') || '' }))
    .filter((entry) => entry.slug)
    .sort(byOrderThenName)

  site = { name: generalData.siteName, tagline: generalData.tagline }

  hero = homepageData.hero ?? {}
  stats = homepageData.stats ?? []
  projectsSection = homepageData.projectsSection ?? {}
  impact = homepageData.impact ?? {}
  aboutSection = aboutData
  disciplines = aboutData.disciplines ?? []
  experienceSection = experienceData
  milestones = [...(experienceData.milestones ?? [])].sort(byOrder)
  tools = skillsData.tools ?? {}
  framework = skillsData.framework ?? {}
  frameworkSteps = framework.steps ?? []
  contactSection = pages.contact ?? {}

  /**
   * Homepage carousel.
   *
   * Each project decides for itself, through its own "Featured on Homepage"
   * toggle. There is deliberately no second list of slugs kept next to the
   * homepage: such a list has to be edited in step with every rename, deletion
   * and addition, and when it drifts out of step a project simply vanishes from
   * the homepage with nothing to indicate why.
   */
  featuredProjects = projects.filter(isFeatured)
}

/** The build's own copy, in the shape applyContent expects. */
export const BAKED_CONTENT = {
  general,
  homepage,
  about,
  experience,
  skills,
  contact,
  projects: Object.entries(projectModules).map(([path, module]) => {
    const data = module.default ?? module
    return { ...data, slug: data.slug || slugFromPath(path), __file: fileFromPath(path) }
  })
}

applyContent(BAKED_CONTENT)

/* These read the live bindings, so they follow a swap without being reassigned. */
export const getProject = (slug) => projects.find((p) => p.slug === slug) ?? null

export const getRelatedProjects = (slug) => projects.filter((p) => p.slug !== slug)
