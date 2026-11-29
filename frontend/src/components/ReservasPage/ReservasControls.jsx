import { Search, X } from 'lucide-react'

const PERIODOS = [
  ['hoy', 'Hoy'],
  ['proximas', 'Próximas'],
  ['todas', 'Todas'],
]

const ESTADOS_FILTRO = [
  ['todos', 'Todas'],
  ['PENDIENTE', 'Pendientes'],
  ['CONFIRMADA', 'Confirmadas'],
  ['cerradas', 'Canceladas y vencidas'],
]

function ReservasControls({ filtro, onFiltroChange, busqueda, onBusquedaChange, estado, onEstadoChange, conteos }) {
  return (
    <div className="res-controles">
      <div className="res-fila">
        <div className="res-segmentos" role="group" aria-label="Período">
          {PERIODOS.map(([valor, etiqueta]) => (
            <button
              key={valor}
              type="button"
              className={`res-segmento ${filtro === valor ? 'activo' : ''}`}
              aria-pressed={filtro === valor}
              onClick={() => onFiltroChange(valor)}
            >
              {etiqueta}
            </button>
          ))}
        </div>

        <label className="res-buscador">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            placeholder="Buscar por nombre o teléfono"
            aria-label="Buscar por nombre o teléfono"
            value={busqueda}
            onChange={(e) => onBusquedaChange(e.target.value)}
          />
          {busqueda && (
            <button type="button" className="res-limpiar" aria-label="Borrar búsqueda" onClick={() => onBusquedaChange('')}>
              <X size={14} aria-hidden="true" />
            </button>
          )}
        </label>
      </div>

      <div className="res-chips" role="group" aria-label="Estado">
        {ESTADOS_FILTRO.map(([valor, etiqueta]) => (
          <button
            key={valor}
            type="button"
            className={`res-chip ${valor} ${estado === valor ? 'activo' : ''}`}
            aria-pressed={estado === valor}
            onClick={() => onEstadoChange(valor)}
          >
            {etiqueta}
            <span className="res-chip-numero">{conteos[valor]}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

export default ReservasControls
