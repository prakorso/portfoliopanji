import React, { useEffect, useState } from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App.jsx'
import { refreshContent } from './lib/liveContent.js'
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
