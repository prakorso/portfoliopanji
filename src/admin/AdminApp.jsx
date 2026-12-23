import { useCallback, useEffect, useMemo, useState } from 'react'
import Field, { FocusReporter } from './Field.jsx'
import Preview from './Preview.jsx'
import schema from './fields.yml'
import './admin.css'

/**
 * Where on the public page each page's fields live, for when a field's value
 * cannot be found by its text — an empty one, or a number.
 */
const SECTION_OF = {
  homepage: 'home',
  about: 'about',
  experience: 'experience',
  skills: 'about',
  contact: 'contact',
  general: 'home'
}

/**
 * The admin.
 *
 * Signs in with a password, reads the current content from the same endpoint
 * the public site reads, and commits an edit back through a function that
 * holds the repository token. The owner never sees GitHub; the history still
 * gets every change as a commit.
 */
const api = async (url, options = {}) => {
  // `no-store` matters: /api/content is served with stale-while-revalidate so
  // that readers of the site get an instant paint, but the editor must never be
  // shown a copy of what it just saved from before it saved it.
  const res = await fetch(url, { credentials: 'same-origin', cache: 'no-store', ...options })
  let body = {}
  try {
    body = await res.json()
  } catch {
    /* an empty or non-JSON reply is handled by the status check below */
  }
  if (!res.ok) throw new Error(body.error || `Gagal (${res.status})`)
  return body
}

export default function AdminApp() {
  const [session, setSession] = useState({ loading: true, signedIn: false, configured: true, canSave: true })

  useEffect(() => {
    api('/api/admin/session')
      .then((s) => setSession({ loading: false, ...s }))
      .catch(() => setSession({ loading: false, signedIn: false, configured: false, canSave: false }))
  }, [])

  useEffect(() => {
    document.title = 'Pengelola Konten — Panji Prakorso'
  }, [])

  if (session.loading) return <Splash>Memuat…</Splash>
  if (!session.signedIn) {
    return <SignIn configured={session.configured} onDone={() => setSession((s) => ({ ...s, signedIn: true }))} />
  }
  return <Workspace canSave={session.canSave} onSignOut={() => setSession((s) => ({ ...s, signedIn: false }))} />
}

const Splash = ({ children }) => (
  <div className="ad-splash">
    <p>{children}</p>
  </div>
)

/* ----------------------------------------------------------------- sign in */

function SignIn({ configured, onDone }) {
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api('/api/admin/session', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ password })
      })
      onDone()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="ad-signin">
      <form className="ad-card" onSubmit={submit}>
        <span className="label">Pengelola konten</span>
        <h1 className="ad-signin__title">Masuk</h1>
        {!configured && (
          <p className="af-error">
            Situs ini belum punya kata sandi admin. Tambahkan <code>ADMIN_PASSWORD</code> di Netlify, lalu
            deploy ulang sekali — nilai rahasia baru sampai ke server pada deploy berikutnya.
          </p>
        )}
        <label className="af-label" htmlFor="pw">Kata sandi</label>
        <input
          id="pw"
          className="af-input"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoFocus
        />
        {error && <p className="af-error">{error}</p>}
        <button className="af-btn" type="submit" disabled={busy || !password}>
          {busy ? 'Memeriksa…' : 'Masuk'}
        </button>
      </form>
    </div>
  )
}

/* --------------------------------------------------------------- workspace */

function Workspace({ canSave, onSignOut }) {
  const [content, setContent] = useState(null)
  const [error, setError] = useState('')
  const [open, setOpen] = useState({ kind: 'page', name: schema.pages[0].name })
  const [menuOpen, setMenuOpen] = useState(false)

  const load = useCallback(() => {
    setError('')
    api('/api/content')
      .then(setContent)
      .catch((e) => setError(e.message))
  }, [])

  useEffect(load, [load])

  const signOut = async () => {
    await api('/api/admin/session', { method: 'DELETE' }).catch(() => {})
    onSignOut()
  }

  const upload = useCallback(async (file) => {
    const body = await api('/api/admin/upload', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(file)
    })
    return body.path
  }, [])

  const projects = useMemo(
    () => [...(content?.projects ?? [])].sort((a, b) => (a.order ?? 999) - (b.order ?? 999)),
    [content]
  )

  if (error) {
    return (
      <Splash>
        {error} <button className="af-btn af-btn--sm" onClick={load}>Coba lagi</button>
      </Splash>
    )
  }
  if (!content) return <Splash>Memuat konten…</Splash>

  const current =
    open.kind === 'page'
      ? { definition: schema.pages.find((p) => p.name === open.name), data: content[open.name] }
      : {
          definition: schema.projects,
          data: projects.find((p) => p.__file === open.name)
        }

  return (
    <div className={`ad ${menuOpen ? 'is-menu-open' : ''}`}>
      <header className="ad-top">
        <button className="ad-burger" type="button" onClick={() => setMenuOpen((v) => !v)} aria-label="Menu">
          ☰
        </button>
        <span className="ad-top__name">Pengelola konten</span>
        <div className="ad-top__right">
          <a className="af-btn af-btn--sm af-btn--ghost" href="/" target="_blank" rel="noreferrer">
            Lihat situs
          </a>
          <button className="af-btn af-btn--sm af-btn--ghost" type="button" onClick={signOut}>
            Keluar
          </button>
        </div>
      </header>

      {!canSave && (
        <p className="ad-banner">
          Menyimpan belum aktif: situs ini belum punya <code>GITHUB_TOKEN</code>. Isi di Netlify, lalu deploy ulang
          sekali. Sampai itu beres, perubahan di sini tidak akan tersimpan.
        </p>
      )}

      <div className="ad-body">
        <nav className="ad-side" aria-label="Bagian">
          <p className="ad-side__title">Halaman</p>
          <ul>
            {schema.pages.map((page) => (
              <li key={page.name}>
                <button
                  type="button"
                  className={open.kind === 'page' && open.name === page.name ? 'is-active' : ''}
                  onClick={() => {
                    setOpen({ kind: 'page', name: page.name })
                    setMenuOpen(false)
                  }}
                >
                  {page.label}
                </button>
              </li>
            ))}
          </ul>

          <p className="ad-side__title">{schema.projects.label}</p>
          <ul>
            {projects.map((project) => (
              <li key={project.__file}>
                <button
                  type="button"
                  className={open.kind === 'project' && open.name === project.__file ? 'is-active' : ''}
                  onClick={() => {
                    setOpen({ kind: 'project', name: project.__file })
                    setMenuOpen(false)
                  }}
                >
                  {project.displayTitle || project.title || project.__file}
                </button>
              </li>
            ))}
          </ul>
          <NewProject
            onCreated={(file) => {
              load()
              setOpen({ kind: 'project', name: file })
              setMenuOpen(false)
            }}
          />
        </nav>

        <main className="ad-main">
          {current.definition && current.data ? (
            <Editor
              key={`${open.kind}:${open.name}`}
              kind={open.kind}
              name={open.name}
              definition={current.definition}
              initial={current.data}
              fullContent={content}
              onUpload={upload}
              onSaved={load}
              onDeleted={() => {
                load()
                setOpen({ kind: 'page', name: schema.pages[0].name })
              }}
            />
          ) : (
            <Splash>Pilih sesuatu di sebelah kiri.</Splash>
          )}
        </main>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ editor */

function Editor({ kind, name, definition, initial, fullContent, onUpload, onSaved, onDeleted }) {
  const [draft, setDraft] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [showPreview, setShowPreview] = useState(true)
  const [locate, setLocate] = useState(null)
  const [missed, setMissed] = useState(false)
  // A project shows up in two places; which one you want depends on the field.
  const [projectView, setProjectView] = useState('case')

  /**
   * The draft as the whole site would see it. The preview renders the real
   * page, so it needs every page, not only the one being edited — with this
   * one's unsaved state swapped in.
   */
  const previewContent = useMemo(() => {
    const base = { ...(fullContent ?? {}) }
    if (kind === 'page') {
      base[name] = draft
    } else {
      base.projects = (base.projects ?? []).map((p) => (p.__file === name ? { ...draft, __file: name } : p))
    }
    return base
  }, [fullContent, draft, kind, name])

  const previewPath = useMemo(() => {
    if (kind === 'page') return '/'
    if (projectView === 'home') return '/'
    const slug = initial?.slug || String(name).replace(/\.yml$/, '')
    return `/projects/${slug}`
  }, [kind, name, initial, projectView])

  /** Point the preview at whatever this field controls. */
  const onFieldFocus = useCallback(
    (value) => {
      if (typeof value !== 'string' || value.trim().length < 3) return
      setMissed(false)
      setLocate({ value, section: kind === 'page' ? SECTION_OF[name] : undefined, at: Date.now() })
    },
    [kind, name]
  )

  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(initial), [draft, initial])

  // Nothing is saved by accident, and nothing is lost by accident either.
  useEffect(() => {
    if (!dirty) return undefined
    const warn = (e) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const save = async () => {
    setBusy(true)
    setError('')
    setNote('')
    try {
      // __file is how this page knows which file a project came from; it is not
      // part of the content and must not be written into it.
      const { __file, ...data } = draft
      const body = await api('/api/admin/save', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ kind, name, data })
      })
      setNote(body.unchanged ? 'Tidak ada yang berubah.' : 'Tersimpan. Situs menyusul dalam semenit.')
      onSaved()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!window.confirm(`Hapus ${name}? Tindakan ini membuat commit penghapusan.`)) return
    setBusy(true)
    setError('')
    try {
      await api('/api/admin/save', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ kind, name, action: 'delete' })
      })
      onDeleted()
    } catch (e) {
      setError(e.message)
      setBusy(false)
    }
  }

  return (
    <div className={`ad-split ${showPreview ? 'is-split' : ''}`}>
      <article className="ad-editor">
      <header className="ad-editor__head">
        <div>
          <span className="label">{kind === 'page' ? 'Halaman' : 'Project'}</span>
          <h2 className="ad-editor__title">{definition.label}</h2>
          {definition.description && <p className="af-hint">{definition.description}</p>}
        </div>
        <div className="ad-editor__actions">
          {note && <span className="ad-note">{note}</span>}
          {error && <span className="af-error">{error}</span>}
          {kind === 'project' && (
            <button className="af-btn af-btn--sm af-btn--danger" type="button" onClick={remove} disabled={busy}>
              Hapus
            </button>
          )}
          <button
            className="af-btn af-btn--sm af-btn--ghost"
            type="button"
            onClick={() => setShowPreview((v) => !v)}
          >
            {showPreview ? 'Sembunyikan pratinjau' : 'Tampilkan pratinjau'}
          </button>
          <button className="af-btn" type="button" onClick={save} disabled={busy || !dirty}>
            {busy ? 'Menyimpan…' : dirty ? 'Simpan' : 'Tersimpan'}
          </button>
        </div>
      </header>

      {missed && (
        <p className="ad-hintline">
          Bagian ini tidak tampil di halaman yang sedang dipratinjau — isinya mungkin cuma dipakai di tempat lain,
          atau masih kosong.
        </p>
      )}

      <FocusReporter.Provider value={onFieldFocus}>
      <div className="ad-editor__fields">
        {(definition.fields ?? []).map((field) => (
          <Field
            key={field.name}
            field={field}
            path={name}
            onUpload={onUpload}
            value={draft?.[field.name]}
            onChange={(next) => setDraft((d) => ({ ...d, [field.name]: next }))}
          />
        ))}
      </div>
      </FocusReporter.Provider>
      </article>

      {showPreview && (
        <aside className="ad-split__preview">
          {kind === 'project' && (
            <div className="ad-preview__where" role="group" aria-label="Halaman yang dipratinjau">
              <button
                type="button"
                className={projectView === 'case' ? 'is-active' : ''}
                onClick={() => setProjectView('case')}
              >
                Halaman studi kasus
              </button>
              <button
                type="button"
                className={projectView === 'home' ? 'is-active' : ''}
                onClick={() => setProjectView('home')}
              >
                Kartu di beranda
              </button>
            </div>
          )}
          <Preview
            path={previewPath}
            draft={previewContent}
            locate={locate}
            onLocated={(found) => setMissed(!found)}
          />
        </aside>
      )}
    </div>
  )
}

/* ------------------------------------------------------------- new project */

function NewProject({ onCreated }) {
  const [slug, setSlug] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const create = async (event) => {
    event.preventDefault()
    const clean = slug.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '')
    if (!clean) return
    setBusy(true)
    setError('')
    try {
      await api('/api/admin/save', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          kind: 'project',
          name: `${clean}.yml`,
          data: { title: clean, slug: clean, order: 99, featured: false }
        })
      })
      setSlug('')
      // A new file changes which files exist, so this one does need a deploy
      // before it can be read live. Give it a moment before reloading.
      setTimeout(() => onCreated(`${clean}.yml`), 1200)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="ad-new" onSubmit={create}>
      <label className="af-label" htmlFor="new-slug">Project baru</label>
      <input
        id="new-slug"
        className="af-input af-input--short"
        placeholder="nama-project"
        value={slug}
        onChange={(e) => setSlug(e.target.value)}
      />
      <button className="af-btn af-btn--sm" type="submit" disabled={busy || !slug.trim()}>
        {busy ? 'Membuat…' : 'Buat'}
      </button>
      {error && <p className="af-error">{error}</p>}
    </form>
  )
}
