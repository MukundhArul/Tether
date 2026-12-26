import React from 'react'
import ReactDOM from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource-variable/space-grotesk'
import '@fontsource-variable/lora'
import '@fontsource-variable/geist'
import '@fontsource-variable/geist-mono'
import App from './App'
import './index.css'
import './workspace.css'
import './controls.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
