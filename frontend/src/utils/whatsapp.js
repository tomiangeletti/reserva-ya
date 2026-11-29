import { diaRelativo } from './tiempo'

/**
 * Link de WhatsApp para escribirle al cliente de una reserva, con un mensaje
 * ya escrito. Los números locales de 10 dígitos llevan el prefijo de Argentina (549).
 */
export function linkWhatsApp(reserva, club) {
  const digitos = reserva.telefono_cliente.replace(/\D/g, '')
  const numero = digitos.length === 10 ? `549${digitos}` : digitos
  const texto = `Hola ${reserva.nombre_cliente}, te escribimos de ${club} por tu reserva del ${diaRelativo(reserva.fecha)} a las ${reserva.hora_inicio.slice(0, 5)} hs.`
  return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`
}
