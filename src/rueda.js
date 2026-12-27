// Quién usa la rueda del mouse: el mapa (zoom) o la página (bajar).
// Se decide al empezar cada giro y se mantiene hasta que la rueda descansa.
export function duenoDeRueda({ baja, tecla, abierto, alFondo, arriba, visible }) {
  if (tecla) return 'mapa' // también es el gesto de pellizcar en un panel táctil
  if (!abierto) return !baja && arriba ? 'mapa' : 'pagina' // sobre las fotos, girar hacia arriba abre el mapa
  if (visible < 0.6) return 'pagina' // casi no se ve: la persona va de paso
  return baja && alFondo ? 'pagina' : 'mapa' // ya no puede alejarse más: sigue la página
}
