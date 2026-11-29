import { ESTADOS } from './formato'

function EstadoClub({ estado }) {
  const info = ESTADOS[estado] ?? { label: estado, tono: 'gris' }
  return <span className={`pl-estado pl-tono-${info.tono}`}>{info.label}</span>
}

export default EstadoClub
