import { aMinutos, duracionLegible, formatoPrecio, minutosDelDia } from '../../utils/tiempo'

function Kpi({ etiqueta, children, detalle }) {
  return (
    <article className="dash-kpi">
      <p className="dash-kpi-etiqueta">{etiqueta}</p>
      <div className="dash-kpi-valor">{children}</div>
      {detalle && <p className="dash-kpi-detalle">{detalle}</p>}
    </article>
  )
}

/**
 * Indicadores del día: ocupación, por confirmar, próximo turno e ingreso estimado.
 * `grilla` o `pendientes` en null = todavía no cargaron (o fallaron): ese indicador muestra "—".
 * "Por confirmar" usa `totalPendientes`, el mismo número que el sidebar (pendientes de cualquier fecha).
 */
function DashboardKpis({ grilla, pendientes, totalPendientes, ahora }) {
  const sinGrilla = grilla === null
  const slots = (grilla ?? []).flatMap((cancha) =>
    // Cada turno trae su precio (precio dinámico); si no viene, el de la cancha.
    cancha.slots.map((slot) => ({ ...slot, cancha: cancha.cancha_nombre, precio: Number(slot.precio ?? cancha.precio) })))
  const ocupados = slots.filter((slot) => slot.estado !== 'libre')
  // El ingreso es la suma del precio de los turnos ocupados.
  const ingreso = ocupados.reduce((total, slot) => total + (Number.isFinite(slot.precio) ? slot.precio : 0), 0)
  const porcentaje = slots.length ? Math.round((ocupados.length / slots.length) * 100) : 0

  const minutoActual = minutosDelDia(ahora)
  const proximo = ocupados
    .filter((slot) => aMinutos(slot.hora_inicio) > minutoActual)
    .sort((a, b) => aMinutos(a.hora_inicio) - aMinutos(b.hora_inicio))[0]

  const cantidad = totalPendientes ?? pendientes?.length ?? null
  const senias = (pendientes ?? []).reduce((total, reserva) => total + Number(reserva.monto_senia), 0)
  let detallePendientes = null
  if (cantidad === 0) detallePendientes = 'Todo al día'
  else if (pendientes && cantidad > pendientes.length) detallePendientes = 'Incluye días anteriores'
  else if (cantidad !== null && pendientes?.length) detallePendientes = `${formatoPrecio(senias)} en señas`
  const vacio = <span className="dash-mono">—</span>

  return (
    <section className="dash-kpis" aria-label="Resumen del día">
      <Kpi
        etiqueta="Ocupación de hoy"
        detalle={sinGrilla ? null : `${ocupados.length} de ${slots.length} turnos`}
      >
        {sinGrilla ? vacio : <span className="dash-mono">{porcentaje}%</span>}
        <div className="dash-barra" role="presentation">
          <div className="dash-barra-relleno" style={{ width: `${sinGrilla ? 0 : porcentaje}%` }} />
        </div>
      </Kpi>

      <Kpi etiqueta="Por confirmar" detalle={detallePendientes}>
        {cantidad === null ? vacio : <span className={`dash-mono ${cantidad ? 'dash-alerta' : ''}`}>{cantidad}</span>}
      </Kpi>

      <Kpi
        etiqueta="Próximo turno"
        detalle={sinGrilla ? null : proximo ? `${proximo.cancha}, ${proximo.nombre ?? proximo.motivo ?? 'sin nombre'}` : 'No hay más turnos hoy'}
      >
        {sinGrilla || !proximo ? vacio : (
          <>
            <span className="dash-mono">{proximo.hora_inicio.slice(0, 5)}</span>
            <span className="dash-kpi-chip">en {duracionLegible(aMinutos(proximo.hora_inicio) - minutoActual)}</span>
          </>
        )}
      </Kpi>

      <Kpi
        etiqueta="Ingreso estimado de hoy"
        detalle={sinGrilla ? null : `${ocupados.length} turno${ocupados.length === 1 ? '' : 's'} ocupado${ocupados.length === 1 ? '' : 's'}`}
      >
        {sinGrilla ? vacio : <span className="dash-mono">{formatoPrecio(ingreso)}</span>}
      </Kpi>
    </section>
  )
}

export default DashboardKpis
