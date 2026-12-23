import { useCallback, useEffect, useRef, useState } from 'react'
import { PREVIEW_CHANNEL } from '../lib/previewBridge.js'

/**
 * The pane that shows what the draft looks like.
 *
 * It is an iframe of the site itself, handed the draft over postMessage — not a
 * rendition of the site written for the editor. Anything that appears here is
 * what a visitor would see, because it is the visitor's page.
 */
export default function Preview({ path, draft, locate, onLocated }) {
  const frame = useRef(null)
  const [ready, setReady] = useState(false)
  const [width, setWidth] = useState('full')
  const [loading, setLoading] = useState(true)

  const send = useCallback((message) => {
    const win = frame.current?.contentWindow
    if (win) win.postMessage({ channel: PREVIEW_CHANNEL, ...message }, window.location.origin)
  }, [])

  // The frame announces itself when its bridge is installed; until then a
  // message would arrive before anything is listening.
  useEffect(() => {
    const onMessage = (event) => {
      if (event.origin !== window.location.origin) return
      if (event.data?.channel !== PREVIEW_CHANNEL) return
      if (event.data.type === 'ready') {
        setReady(true)
        setLoading(false)
      }
      if (event.data.type === 'located') onLocated?.(event.data.found)
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [onLocated])

  // Reloading drops the bridge, so wait to be told it is back.
  useEffect(() => {
    setReady(false)
    setLoading(true)
  }, [path])

  /**
   * Keep saying hello until the frame answers.
   *
   * The bridge is installed from a React effect, which runs after the frame's
   * load event — so a greeting sent the moment it loads can arrive before
   * anything is listening, and the pane would then sit there doing nothing.
   */
  useEffect(() => {
    if (ready) return undefined
    const id = setInterval(() => send({ type: 'hello' }), 250)
    return () => clearInterval(id)
  }, [ready, send])

  // Typing should show up as it is typed, but not re-render on every keystroke.
  useEffect(() => {
    if (!ready) return undefined
    const id = setTimeout(() => send({ type: 'content', content: draft }), 280)
    return () => clearTimeout(id)
  }, [draft, ready, send])

  useEffect(() => {
    if (!ready || !locate) return
    send({ type: 'locate', value: locate.value, section: locate.section })
  }, [locate, ready, send])

  return (
    <section className="ad-preview" aria-label="Pratinjau">
      <header className="ad-preview__bar">
        <span className="ad-preview__title">Pratinjau</span>
        <div className="ad-preview__sizes" role="group" aria-label="Lebar pratinjau">
          {[
            ['full', 'Layar penuh'],
            ['tablet', 'Tablet'],
            ['phone', 'HP']
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={width === key ? 'is-active' : ''}
              onClick={() => setWidth(key)}
              title={label}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="af-btn af-btn--sm af-btn--ghost"
          onClick={() => {
            setReady(false)
            setLoading(true)
            if (frame.current) frame.current.src = frame.current.src
          }}
        >
          Muat ulang
        </button>
      </header>

      <div className={`ad-preview__stage is-${width}`}>
        {loading && <p className="ad-preview__loading">Memuat situs…</p>}
        <iframe
          ref={frame}
          className="ad-preview__frame"
          src={path}
          title="Pratinjau situs"
          onLoad={() => setLoading(false)}
        />
      </div>
    </section>
  )
}
