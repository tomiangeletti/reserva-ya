import { CalendarCheck, CircleAlert, MessageCircle, Repeat, Settings, Sun } from 'lucide-react'
import { Link } from 'react-router-dom'

import './AyudaPage.css'

function Tema({ icono: Icono, titulo, children, ancho = false }) {
  return (
    <section className={`ayu-tema ${ancho ? 'ancho' : ''}`}>
      <h2 className="ayu-tema-titulo">
        <Icono size={16} aria-hidden="true" />
        {titulo}
      </h2>
      {children}
    </section>
  )
}

function Pasos({ children }) {
  return <ol className="ayu-pasos">{children}</ol>
}

const ESTADOS = [
  ['pendiente', 'Pendiente', 'Reserva online esperando la seña. Se libera sola a los 30 minutos si no la confirmás.'],
  ['confirmada', 'Confirmada', 'La seña llegó y la confirmaste.'],
  ['reservada', 'Reservada', 'La cargaste a mano, por ejemplo una reserva que llegó por WhatsApp.'],
  ['fijo', 'Turno fijo', 'Ocupa ese horario todas las semanas.'],
  ['cerrada', 'Cancelada o vencida', 'Ya no ocupa la cancha: el horario volvió a estar libre.'],
]

function AyudaPage() {
  return (
    <div className="ayu">
      <header className="ayu-cabecera">
        <h1 className="ayu-titulo">Ayuda</h1>
        <p className="ayu-ayuda">Cómo hacer las tareas de todos los días en el panel del club.</p>
      </header>

      <div className="ayu-grilla">
        <Tema icono={CalendarCheck} titulo="Confirmar una reserva online">
          <p>Las reservas que hacen los jugadores desde la página quedan <strong>pendientes</strong> hasta que confirmás la seña.</p>
          <Pasos>
            <li>Buscala en <strong>Por confirmar</strong> del <Link to="/admin">Dashboard</Link>, o en <Link to="/admin/reservas">Reservas</Link> con el filtro Pendientes.</li>
            <li>Verificá que llegó la transferencia.</li>
            <li>Tocá <strong>Confirmar seña</strong>.</li>
          </Pasos>
          <p className="ayu-nota">Si no corresponde, tocá <strong>Cancelar</strong> y confirmá. El botón de WhatsApp abre un chat con el jugador con un mensaje ya escrito.</p>
        </Tema>

        <Tema icono={MessageCircle} titulo="Cargar una reserva de WhatsApp">
          <p>Para ocupar a mano un horario que te pidieron por WhatsApp o por teléfono:</p>
          <Pasos>
            <li>Entrá a <Link to="/admin/canchas">Canchas y turnos</Link> y elegí la fecha.</li>
            <li>Tocá el horario libre (el <span className="ayu-mono">+</span>) de la cancha acordada.</li>
            <li>Elegí <strong>Reservada</strong>, escribí el nombre y tocá <strong>Ocupar turno</strong>.</li>
          </Pasos>
          <p className="ayu-nota">Ese horario deja de aparecer disponible en la página de reservas.</p>
        </Tema>

        <Tema icono={Repeat} titulo="Turnos fijos">
          <p>Para alguien que juega todas las semanas el mismo día y a la misma hora.</p>
          <Pasos>
            <li>En <Link to="/admin/canchas">Canchas y turnos</Link>, tocá un horario libre y elegí <strong>Turno fijo</strong>. Para varios turnos seguidos, usá <Link to="/admin/config">Configuración</Link>, en Turnos fijos.</li>
            <li>Escribí a nombre de quién va y guardalo.</li>
          </Pasos>
          <p className="ayu-nota"><strong>Liberar</strong> lo pausa sin borrarlo, por ejemplo si una semana no vienen. <strong>Eliminar</strong> lo borra para siempre.</p>
        </Tema>

        <Tema icono={Settings} titulo="Precios, horarios y datos del club">
          <p>En <Link to="/admin/config">Configuración</Link> cambiás:</p>
          <ul className="ayu-lista">
            <li>Precio del turno y seña.</li>
            <li>Precio dinámico: habilitalo en la cancha para cobrar otro precio a partir de un horario (por ejemplo, desde las 18:00). Cada turno cobra según su hora de inicio y la seña no cambia.</li>
            <li>Hora de apertura, de cierre y duración del turno. Abajo ves cómo quedan los turnos del día.</li>
            <li>Dirección, alias de transferencia y WhatsApp del club.</li>
          </ul>
          <p className="ayu-nota">Los precios nuevos se aplican a las reservas nuevas. Las que ya existen conservan sus importes.</p>
        </Tema>

        <Tema icono={CircleAlert} titulo="Qué significa cada estado" ancho>
          <ul className="ayu-estados">
            {ESTADOS.map(([clase, nombre, detalle]) => (
              <li key={clase} className={`ayu-estado ${clase}`}>
                <span className="ayu-estado-nombre">{nombre}</span>
                <span className="ayu-estado-detalle">{detalle}</span>
              </li>
            ))}
          </ul>
          <p className="ayu-nota">Una reserva online se libera cancelándola desde Reservas o el Dashboard. Una reservada o un turno fijo se liberan tocando su horario en Canchas y turnos.</p>
        </Tema>

        <Tema icono={Sun} titulo="Rutina recomendada" ancho>
          <Pasos>
            <li>Al abrir, mirá el <Link to="/admin">Dashboard</Link>: confirmá las señas que llegaron y revisá lo que queda del día.</li>
            <li>Durante el día, <strong>Ahora en las canchas</strong> te muestra quién está jugando y cuándo termina cada turno.</li>
            <li>Al cerrar, revisá en Canchas y turnos que no haya horarios ocupados por error para mañana.</li>
          </Pasos>
          <div className="ayu-aviso">
            <strong>¿El sistema no responde?</strong> Revisá primero la conexión a internet. Si sigue sin andar, avisale al responsable técnico.
          </div>
        </Tema>
      </div>
    </div>
  )
}

export default AyudaPage
