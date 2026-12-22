/**
 * Horas de inicio de los turnos de una cancha, igual que generar_horas() del
 * backend. `cierre` "00:00" o "23:59" significa que cierra a la medianoche, y
 * un cierre menor que la apertura pertenece al día siguiente.
 */
export function horasDeGrilla(apertura, cierre, duracion) {
  if (!apertura || !cierre || !(duracion > 0)) return []
  const a = new Date(2000, 0, 1, Number(apertura.slice(0, 2)), Number(apertura.slice(3, 5)))
  let c = new Date(2000, 0, 1, Number(cierre.slice(0, 2)), Number(cierre.slice(3, 5)))
  if (cierre.startsWith('23:59')) {
    c = new Date(2000, 0, 2, 0, 0)
  } else if (c <= a) {
    c = new Date(2000, 0, 2, c.getHours(), c.getMinutes())
  }
  const horas = []
  const actual = new Date(a)
  while (actual.getTime() + duracion * 60000 <= c.getTime()) {
    horas.push(`${String(actual.getHours()).padStart(2, '0')}:${String(actual.getMinutes()).padStart(2, '0')}`)
    actual.setTime(actual.getTime() + duracion * 60000)
  }
  return horas
}

/** "18:00:00" → "18:00". */
export function horaCorta(valor) {
  return valor?.slice(0, 5) ?? ''
}

/** El cierre es la medianoche ("00:00" o "23:59"). */
export function cierraAMedianoche(cierre) {
  const c = horaCorta(cierre)
  return c === '00:00' || c === '23:59'
}

/**
 * El club abre ese día, igual que club_abre_el() del backend.
 * `diasAbiertos` usa 0 = domingo ... 6 = sábado (como Date.getDay()); si no
 * viene (backend viejo), el club abre todos los días.
 */
export function clubAbreEl(fechaISO, diasAbiertos) {
  if (!Array.isArray(diasAbiertos)) return true
  const [y, m, d] = fechaISO.split('-').map(Number)
  return diasAbiertos.includes(new Date(y, m - 1, d).getDay())
}

/**
 * La cancha tiene precio dinámico (un precio distinto a partir de una hora).
 * El precio de cada turno lo calcula el backend (precio_del_turno() en
 * slots.py) y viene en `precio` de cada slot de la disponibilidad y la grilla.
 */
export function tienePrecioDinamico(cancha) {
  return Boolean(cancha?.precio_desde_hora) && cancha?.precio_diferencial != null
}
