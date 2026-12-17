import { useState } from 'react'
import { Trash2 } from 'lucide-react'

import Button2 from '../ui/button-2'

/**
 * Borra el club y todos sus datos. Como no se puede deshacer, para confirmar
 * hay que escribir el subdominio del club (el backend lo vuelve a validar).
 */
function EliminarClub({ club, onEliminar }) {
  const [abierto, setAbierto] = useState(false)
  const [texto, setTexto] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const coincide = texto.trim().toLowerCase() === club.subdominio
  const reservas = club.reservas_totales

  async function eliminar(e) {
    e.preventDefault()
    if (!coincide) return
    setOcupado(true)
    setError('')
    try {
      await onEliminar(texto.trim())
    } catch (err) {
      setError(err.message)
      setOcupado(false)
    }
  }

  function cerrar() {
    setAbierto(false)
    setTexto('')
    setError('')
  }

  return (
    <section className="pl-panel pl-peligro">
      <div className="pl-panel-cabecera">
        <h2 className="pl-panel-titulo">Eliminar club</h2>
        <p className="pl-panel-descripcion">
          Borra el club con su admin, canchas, configuración, logo, reservas, turnos fijos e historial. No se puede deshacer y el subdominio queda libre.
        </p>
      </div>

      {!abierto ? (
        <div className="pl-acciones">
          <Button2 className="btn2-peligro" onClick={() => setAbierto(true)}>
            <Trash2 size={14} aria-hidden="true" /> Eliminar club
          </Button2>
        </div>
      ) : (
        <form className="pl-peligro-form" onSubmit={eliminar}>
          {reservas > 0 && (
            <p className="pl-peligro-alerta">
              Este club tiene {reservas} reserva{reservas === 1 ? '' : 's'} cargada{reservas === 1 ? '' : 's'}: se borran todas.
            </p>
          )}
          <label className="pl-peligro-label" htmlFor="pl-confirmar-eliminar">
            Para confirmar, escribí <span className="pl-mono">{club.subdominio}</span>
          </label>
          <input
            id="pl-confirmar-eliminar"
            className="pl-input pl-mono"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            autoComplete="off"
            spellCheck={false}
            autoFocus
          />
          {error && <p className="pl-error" role="alert">{error}</p>}
          <div className="pl-confirmar-botones">
            <Button2 type="submit" className="btn2-peligro" disabled={!coincide || ocupado}>
              {ocupado ? 'Eliminando…' : 'Eliminar definitivamente'}
            </Button2>
            <Button2 className="btn2-sec" disabled={ocupado} onClick={cerrar}>
              Cancelar
            </Button2>
          </div>
        </form>
      )}
    </section>
  )
}

export default EliminarClub
