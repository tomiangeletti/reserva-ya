import { useState } from 'react'
import { MessageCircle } from 'lucide-react'

import Button2 from '../ui/button-2'
import { cuentaRegresiva, formatoPrecio, hoyISO } from '../../utils/tiempo'
import { linkWhatsApp } from '../../utils/whatsapp'

const ESTADO_LABEL = {
  PENDIENTE: 'Pendiente',
  CONFIRMADA: 'Confirmada',
  EXPIRADA: 'Vencida',
  CANCELADA: 'Cancelada',
}

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/** "Hoy, viernes 20 de noviembre", "Mañana, …", "Ayer, …" o "Lunes 23 de noviembre". */
function tituloDia(iso) {
  const [y, m, d] = iso.split('-').map(Number)
  const fecha = new Date(y, m - 1, d)
  const largo = `${DIAS[fecha.getDay()]} ${d} de ${MESES[m - 1]}`
  const hoy = hoyISO()
  const manana = hoyISO(new Date(Date.now() + 86400000))
  const ayer = hoyISO(new Date(Date.now() - 86400000))
  const prefijo = iso === hoy ? 'Hoy' : iso === manana ? 'Mañana' : iso === ayer ? 'Ayer' : null
  const texto = largo.charAt(0).toUpperCase() + largo.slice(1)
  return prefijo ? `${prefijo}, ${largo}` : texto
}

/**
 * Agrupa reservas consecutivas del mismo día respetando el orden de días que
 * trae la API; dentro de cada día, los horarios van de temprano a tarde.
 */
function agruparPorDia(reservas) {
  const grupos = []
  for (const reserva of reservas) {
    const ultimo = grupos[grupos.length - 1]
    if (ultimo?.fecha === reserva.fecha) ultimo.reservas.push(reserva)
    else grupos.push({ fecha: reserva.fecha, reservas: [reserva] })
  }
  for (const grupo of grupos) {
    grupo.reservas.sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio) || a.cancha_nombre.localeCompare(b.cancha_nombre))
  }
  return grupos
}

function Fila({ reserva, club, ahora, ocupado, onAction }) {
  const [preguntando, setPreguntando] = useState(false)
  const pendiente = reserva.estado === 'PENDIENTE'
  const activa = pendiente || reserva.estado === 'CONFIRMADA'
  const restante = pendiente && reserva.expira_en ? (new Date(reserva.expira_en) - ahora) / 1000 : null
  const urgente = restante !== null && restante < 5 * 60

  return (
    <tr className={`res-fila-tabla ${reserva.estado.toLowerCase()}`}>
      <td className="res-mono res-hora">{reserva.hora_inicio.slice(0, 5)}</td>
      <td>{reserva.cancha_nombre}</td>
      <td>
        <span className="res-cliente">{reserva.nombre_cliente}</span>
        <span className="res-telefono res-mono">{reserva.telefono_cliente}</span>
      </td>
      <td className="res-mono res-num">{formatoPrecio(reserva.precio_cancha)}</td>
      <td className="res-mono res-num">{formatoPrecio(reserva.monto_senia)}</td>
      <td>
        <span className={`res-estado ${reserva.estado.toLowerCase()}`}>{ESTADO_LABEL[reserva.estado] ?? reserva.estado}</span>
        {restante !== null && (
          <span className={`res-vence res-mono ${urgente ? 'urgente' : ''}`} title="Si no se confirma, la reserva se libera sola">
            {restante > 0 ? `vence en ${cuentaRegresiva(restante)}` : 'venciendo…'}
          </span>
        )}
      </td>
      <td>
        <div className="res-acciones">
          {preguntando ? (
            <>
              <span className="res-pregunta">¿Cancelar la reserva?</span>
              <Button2 className="btn2-sec res-btn" onClick={() => setPreguntando(false)}>No</Button2>
              <Button2 className="btn2-peligro res-btn" disabled={ocupado} onClick={() => { setPreguntando(false); onAction(reserva.id, 'cancelar') }}>
                Sí, cancelar
              </Button2>
            </>
          ) : (
            <>
              {activa && (
                <a className="res-icono-btn" href={linkWhatsApp(reserva, club)} target="_blank" rel="noreferrer" aria-label={`Escribirle a ${reserva.nombre_cliente} por WhatsApp`} title="WhatsApp">
                  <MessageCircle size={16} aria-hidden="true" />
                </a>
              )}
              {activa && <Button2 className="btn2-sec res-btn" disabled={ocupado} onClick={() => setPreguntando(true)}>Cancelar</Button2>}
              {pendiente && <Button2 className="btn2-primary res-btn" disabled={ocupado} onClick={() => onAction(reserva.id, 'confirmar')}>Confirmar seña</Button2>}
            </>
          )}
        </div>
      </td>
    </tr>
  )
}

function ReservasTable({ reservas, club, ahora, ocupado, onAction }) {
  return (
    <div className="res-tabla-wrap">
      <table className="res-tabla">
        <colgroup>
          <col className="res-col-hora" />
          <col className="res-col-cancha" />
          <col />
          <col className="res-col-num" />
          <col className="res-col-num" />
          <col className="res-col-estado" />
          <col className="res-col-acciones" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col">Hora</th>
            <th scope="col">Cancha</th>
            <th scope="col">Cliente</th>
            <th scope="col" className="res-num">Precio</th>
            <th scope="col" className="res-num">Seña</th>
            <th scope="col">Estado</th>
            <th scope="col"><span className="res-oculto">Acciones</span></th>
          </tr>
        </thead>
        {agruparPorDia(reservas).map((grupo) => (
          <tbody key={grupo.fecha}>
            <tr className="res-dia">
              <th scope="colgroup" colSpan={7}>
                <span>{tituloDia(grupo.fecha)}</span>
                <span className="res-dia-cantidad">{grupo.reservas.length} {grupo.reservas.length === 1 ? 'reserva' : 'reservas'}</span>
              </th>
            </tr>
            {grupo.reservas.map((reserva) => (
              <Fila key={reserva.id} reserva={reserva} club={club} ahora={ahora} ocupado={ocupado} onAction={onAction} />
            ))}
          </tbody>
        ))}
      </table>
    </div>
  )
}

export default ReservasTable
