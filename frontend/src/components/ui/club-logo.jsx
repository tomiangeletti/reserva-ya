import { useState } from 'react'

/**
 * Logo del club. Si no tiene (o la imagen no carga), muestra `alternativa`:
 * las iniciales en la página de reservas o la marca de Reservas ya en el panel.
 */
function ClubLogo({ url, nombre, className = '', alternativa = null }) {
  const [fallo, setFallo] = useState(null)

  if (!url || fallo === url) return alternativa
  return (
    <img
      className={`club-logo ${className}`}
      src={url}
      alt={nombre ? `Logo de ${nombre}` : ''}
      onError={() => setFallo(url)}
    />
  )
}

export default ClubLogo
