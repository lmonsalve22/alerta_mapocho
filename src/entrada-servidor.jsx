import { renderToString } from 'react-dom/server'
import resumen from 'virtual:resumen'
import App from './App.jsx'

export { resumen }
export * from './contenido.js'
export const html = () => renderToString(<App />)