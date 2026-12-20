import { useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

/**
 * Fotos del club en un carrusel compacto, como Instagram web: flechas sobre
 * la imagen (no aparecen en la primera ni en la última) y puntitos abajo.
 * En el celular se desliza con el dedo: es un scroll horizontal con
 * scroll-snap, así que el swipe es el nativo del navegador.
 * Sin fotos no muestra nada.
 */
function FotosCarrusel({ fotos, nombreClub }) {
  const pista = useRef(null)
  const [actual, setActual] = useState(0)

  if (!fotos?.length) return null
  const total = fotos.length

  function ir(indice) {
    const el = pista.current
    if (!el) return
    const reducir = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    el.scrollTo({ left: indice * el.clientWidth, behavior: reducir ? 'auto' : 'smooth' })
  }

  function alDesplazar() {
    const el = pista.current
    if (!el || !el.clientWidth) return
    const indice = Math.round(el.scrollLeft / el.clientWidth)
    if (indice !== actual) setActual(Math.min(Math.max(indice, 0), total - 1))
  }

  return (
    <section className="reservar-fotos" aria-roledescription="carrusel" aria-label={`Fotos de ${nombreClub}`}>
      <div className="reservar-fotos-pista" ref={pista} onScroll={alDesplazar}>
        {fotos.map((url, indice) => (
          <img
            key={url}
            className="reservar-fotos-img"
            src={url}
            alt={`Foto ${indice + 1} de ${total} de ${nombreClub}`}
            loading="lazy"
            draggable="false"
          />
        ))}
      </div>

      {total > 1 && (
        <>
          {actual > 0 && (
            <button type="button" className="reservar-fotos-flecha anterior" onClick={() => ir(actual - 1)} aria-label="Foto anterior">
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
          )}
          {actual < total - 1 && (
            <button type="button" className="reservar-fotos-flecha siguiente" onClick={() => ir(actual + 1)} aria-label="Foto siguiente">
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          )}
          <div className="reservar-fotos-puntos" aria-hidden="true">
            {fotos.map((url, indice) => (
              <span key={url} className={`reservar-fotos-punto ${indice === actual ? 'activo' : ''}`} />
            ))}
          </div>
        </>
      )}
    </section>
  )
}

export default FotosCarrusel
