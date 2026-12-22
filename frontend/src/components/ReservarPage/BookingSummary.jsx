function SummaryRow({ etiqueta, valor, mono = false, total = false }) {
  return (
    <div className={`reservar-fila ${total ? 'total' : ''}`}>
      <span className="reservar-fila-etiq">{etiqueta}</span>
      <span className={`reservar-fila-valor ${mono ? 'reservar-mono' : ''}`}>{valor}</span>
    </div>
  )
}

function BookingSummary({ turno, config, formatoDia, formatoPrecio }) {
  // Precio del horario elegido (con precio dinámico puede variar según la hora).
  const precio = Number(turno.precio ?? config.precio_cancha_default)
  const total = Number.isFinite(precio) ? formatoPrecio(precio) : '—'
  return (
    <div className="reservar-resumen">
      <SummaryRow etiqueta="Cancha" valor={turno.cancha_nombre} />
      <SummaryRow etiqueta="Día" valor={formatoDia(turno.fecha)} />
      <SummaryRow etiqueta="Horario" valor={`${turno.hora} hs`} mono />
      <SummaryRow etiqueta="Precio" valor={total} mono />
      <SummaryRow etiqueta="Total" valor={total} mono total />
    </div>
  )
}

export { SummaryRow }
export default BookingSummary
