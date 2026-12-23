import React, { useEffect, useState } from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App.jsx'
import { refreshContent } from './lib/liveContent.js'

/**
 * True only inside a frame on this same origin — i.e. the admin's preview pane.
 * Checked here, before importing anything, so a reader of the portfolio never
 * downloads the preview machinery at all.
 */
function framedByAdmin() {
  try {
    return window.parent !== window && window.parent.location.origin === window.location.origin
  } catch {
    return false
  }
}
import './styles/tokens.css'
import './styles/global.css'
import './styles/components.css'

/**
 * Paints from the content baked into the bundle, then asks the repository what
 * it says now. Almost always the answer is "the same thing" and nothing
 * happens; when an edit has been published since the last deploy, the content
 * modules are swapped and App is remounted to pick it up.
 *
 * The router sits outside the remount so the reader stays on the page they
 * were reading.
 *
 * The same remount is what lets the admin's preview pane show a draft: it hands
 * this page content over the same path, and the page redraws from it.
 */
function Root() {
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    let cancelled = false
    refreshContent().then((changed) => {
      if (changed && !cancelled) setRevision((n) => n + 1)
    })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!framedByAdmin()) return
    import('./lib/previewBridge.js').then(({ installPreviewBridge }) => {
      installPreviewBridge(() => setRevision((n) => n + 1))
    })
  }, [])

  return (
    <BrowserRouter>
      <App key={revision} />
    </BrowserRouter>
  )
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>
)
