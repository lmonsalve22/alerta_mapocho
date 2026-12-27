import { hydrateRoot, createRoot } from 'react-dom/client'
import '@fontsource-variable/figtree'
import './estilos.css'
import App from './App.jsx'

const raiz = document.getElementById('raiz')
if (raiz.firstElementChild) hydrateRoot(raiz, <App />)
else createRoot(raiz).render(<App />)
