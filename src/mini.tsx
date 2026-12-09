import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { MiniWindow } from './features/mini-window/MiniWindow'
import './mini.css'

const rootElement = document.getElementById('root')

if (rootElement === null) {
  throw new Error('Mini Window React root was not found')
}

createRoot(rootElement).render(
  <StrictMode>
    <MiniWindow />
  </StrictMode>
)
