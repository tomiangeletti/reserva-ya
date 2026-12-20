import Button2 from '../ui/button-2'

function DatePicker({ dias, fecha, onSelect }) {
  return (
    <div className="reservar-dias">
      {dias.map((dia) => (
        <Button2
          key={dia.fecha}
          className={`reservar-dia ${fecha === dia.fecha ? 'activo' : ''} ${dia.cerrado ? 'cerrado' : ''}`}
          aria-pressed={dia.cerrado ? undefined : fecha === dia.fecha}
          aria-label={dia.cerrado ? `${dia.nombre} ${dia.numero}, cerrado` : undefined}
          disabled={dia.cerrado}
          onClick={() => onSelect(dia.fecha)}
        >
          <span className="reservar-dia-nombre">{dia.nombre}</span>
          <span className="reservar-dia-num">{dia.numero}</span>
          {dia.cerrado && <span className="reservar-dia-cerrado">Cerrado</span>}
        </Button2>
      ))}
    </div>
  )
}

export default DatePicker
