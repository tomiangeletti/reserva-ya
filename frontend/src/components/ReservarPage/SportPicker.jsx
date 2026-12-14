import Button2 from '../ui/button-2'

/** Selector de deporte: solo se muestra si el club tiene canchas de más de uno. */
function SportPicker({ deportes, deporte, onSelect }) {
  return (
    <div className="reservar-canchas" role="group" aria-label="Deporte">
      {deportes.map((item) => (
        <Button2 key={item} className={`reservar-cancha ${deporte === item ? 'activo' : ''}`} aria-pressed={deporte === item} onClick={() => onSelect(item)}>
          {item}
        </Button2>
      ))}
    </div>
  )
}

export default SportPicker
