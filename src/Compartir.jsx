import { useId, useRef, useState } from 'react'
import { TITULO } from './contenido.js'

// En el celular abre el menú de compartir del propio teléfono; en el computador, WhatsApp o copiar.
export default function Compartir({ enlace }) {
  const menu = useId()
  const [estado, setEstado] = useState('')
  const reloj = useRef(0)
  const avisar = (t) => { setEstado(t); clearTimeout(reloj.current); reloj.current = setTimeout(() => setEstado(''), 4000) }
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(enlace())
      avisar('Enlace copiado')
    } catch {
      avisar('No se pudo copiar')
    }
  }
  // El botón abre y cierra el menú por sí solo (popoverTarget); aquí van sólo las excepciones.
  const abrir = async (e) => {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      e.preventDefault()
      try { await navigator.share({ title: TITULO, url: enlace() }) } catch { /* la persona cerró el menú */ }
    } else if (!('popover' in HTMLElement.prototype)) copiar() // navegador antiguo, sin menús emergentes
  }
  const whatsapp = (e) => { e.currentTarget.href = `https://wa.me/?text=${encodeURIComponent(`${TITULO} ${enlace()}`)}` }
  return (
    <div className="compartir">
      <button type="button" className="compartir-boton" popoverTarget={menu} onClick={abrir}>
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 15V4m0 0L7.5 8.5M12 4l4.5 4.5M5 13v6h14v-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <span>Compartir</span>
      </button>
      <div id={menu} popover="auto" className="compartir-menu">
        <p>El enlace abre este mismo lugar, estas fechas y esta vista.</p>
        <a className="boton" href="https://wa.me/" target="_blank" rel="noopener" onClick={whatsapp} onAuxClick={whatsapp}>Enviar por WhatsApp</a>
        <button type="button" className="boton boton-suave" onClick={copiar}>Copiar el enlace</button>
      </div>
      <p role="status" className={`compartir-estado${estado ? ' visible' : ''}`}>{estado}</p>
    </div>
  )
}
