import Button2 from '../ui/button-2'

const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
// Orden de la semana empezando en lunes (0 = domingo, como en el backend).
const ORDEN_DIAS = [1, 2, 3, 4, 5, 6, 0]

/** "Lunes" → "lunes", "Sábado" → "sábados". */
function plural(dia) {
  const minuscula = dia.toLowerCase()
  return minuscula.endsWith('s') ? minuscula : `${minuscula}s`
}

/** [1, 2, 0] → "lunes, martes y domingos". */
function listaDias(dias) {
  const nombres = ORDEN_DIAS.filter((dia) => dias.includes(dia)).map((dia) => plural(DIAS[dia]))
  if (nombres.length <= 1) return nombres.join('')
  return `${nombres.slice(0, -1).join(', ')} y ${nombres.at(-1)}`
}

/**
 * Días de la semana en que abre el club. Se guarda aparte del resto de la
 * configuración, con su propio botón.
 */
function OpeningDaysSection({ abiertos, guardados, guardando, error, guardado, onToggle, onGuardar, onDescartar }) {
  const cambios = ORDEN_DIAS.some((dia) => abiertos.includes(dia) !== guardados.includes(dia))
  const ninguno = abiertos.length === 0
  // Días que pasan de abiertos a cerrados con este cambio.
  const seCierran = guardados.filter((dia) => !abiertos.includes(dia))

  return (
    <section className="cfg-panel cfg-panel-dias">
      <header className="cfg-panel-cabecera">
        <h2 className="cfg-panel-titulo">Días de apertura</h2>
        <p className="cfg-panel-descripcion">
          Marcá los días que abre el club. Los días cerrados no aparecen para reservar en la página de reservas.
        </p>
      </header>

      <div className="cfg-dias" role="group" aria-label="Días de apertura">
        {ORDEN_DIAS.map((dia) => {
          const abierto = abiertos.includes(dia)
          return (
            <button
              key={dia}
              type="button"
              className={`cfg-dia ${abierto ? 'abierto' : ''}`}
              aria-pressed={abierto}
              onClick={() => onToggle(dia)}
              disabled={guardando}
            >
              <span className="cfg-dia-nombre">{DIAS[dia]}</span>
              <span className="cfg-dia-estado">{abierto ? 'Abierto' : 'Cerrado'}</span>
            </button>
          )
        })}
      </div>

      {(ninguno || seCierran.length > 0) && (
        <div className="cfg-dias-avisos">
          {ninguno ? (
            <p className="cfg-dias-aviso alerta" role="alert">
              El club tiene que abrir al menos un día. Si querés dejar de recibir reservas por un tiempo, desactivá las canchas.
            </p>
          ) : (
            <p className="cfg-dias-aviso">
              Las reservas y turnos fijos que ya existen los {listaDias(seCierran)} no se cancelan: revisalos en Reservas y avisá a los jugadores si hace falta.
            </p>
          )}
        </div>
      )}

      {(cambios || guardado || error) && (
        <div className="cfg-dias-pie" role="status">
          <span className={`cfg-dias-pie-texto ${error ? 'error' : cambios ? '' : 'ok'}`}>
            {error || (cambios ? 'Tenés cambios sin guardar' : 'Días guardados')}
          </span>
          {cambios && (
            <div className="cfg-barra-acciones">
              <Button2 className="btn2-sec cfg-btn" onClick={onDescartar} disabled={guardando}>Descartar</Button2>
              <Button2 className="btn2-primary cfg-btn" onClick={onGuardar} disabled={guardando || ninguno}>
                {guardando ? 'Guardando…' : 'Guardar días'}
              </Button2>
            </div>
          )}
        </div>
      )}
    </section>
  )
}

export default OpeningDaysSection
