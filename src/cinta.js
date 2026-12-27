import { useEffect, useState } from 'react'

const pedidas = new Map()
// Color medido de cada parte del río en una fecha: pesa 2 KB y se pide sólo al usar «Color exagerado».
export function pedirCinta(id) {
  if (!pedidas.has(id)) {
    pedidas.set(id, fetch(`${import.meta.env.BASE_URL}data/cinta/${id}.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .catch(() => { pedidas.delete(id); return null }))
  }
  return pedidas.get(id)
}

// undefined: cargando o no corresponde; null: falló.
export function useCinta(foto, activa) {
  const [c, setC] = useState({})
  useEffect(() => {
    if (!activa || !foto.cinta) return undefined
    let vivo = true
    pedirCinta(foto.id).then((d) => vivo && setC({ id: foto.id, d }))
    return () => { vivo = false }
  }, [foto, activa])
  return c.id === foto.id ? c.d : undefined
}
