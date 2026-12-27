import { renderToString } from 'react-dom/server'
import { meta } from 'virtual:datos'
import App from './App.jsx'

export { meta }
export * from './contenido.js'
export const html = () => renderToString(<App />)
