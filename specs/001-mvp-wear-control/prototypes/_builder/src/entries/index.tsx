import React from 'react'
import { createRoot } from 'react-dom/client'
import 'svs-react-ui/dist/assets/styles/fonts/default.css'
import 'svs-react-ui/dist/assets/styles/fonts/ick.css'
import '../styles/app.css'
import { GalleryIndex } from '../variants/GalleryIndex'

createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <GalleryIndex />
  </React.StrictMode>,
)
