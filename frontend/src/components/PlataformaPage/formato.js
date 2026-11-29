import { useCallback } from 'react'

import { useAuth } from '../../api/auth'
import { apiFetch } from '../../api/client'

/** Estados efectivos que devuelve la API y cómo se muestran. */
export const ESTADOS = {
  TRIAL: { label: 'En prueba', tono: 'azul' },
  ACTIVO: { label: 'Activo', tono: 'verde' },
  VENCIDO: { label: 'Prueba vencida', tono: 'rojo' },
  SUSPENDIDO: { label: 'Suspendido', tono: 'rojo' },
  INACTIVO: { label: 'Inactivo', tono: 'gris' },
}

export const PLANES = { FREE: 'Free', BASICO: 'Básico' }

/** Días sin entrar a partir de los cuales se marca al club como "sin uso". */
export const DIAS_SIN_USO = 7

const DIA_MS = 86400000

/** apiFetch contra /api/plataforma que cierra la sesión si la API responde 401. */
export function useApiPlataforma() {
  const { logout } = useAuth()
  return useCallback(
    async (path, opciones) => {
      try {
        return await apiFetch(`/plataforma${path}`, opciones)
      } catch (err) {
        if (err.status === 401) logout()
        throw err
      }
    },
    [logout],
  )
}

/** Dominio de los clubes, a partir del dominio del panel ("panel.x.com" → "x.com"). */
export function dominioClubes() {
  return window.location.host.replace(/^panel\./, '')
}

export function fechaCorta(iso) {
  if (!iso) return '—'
  return new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso))
}

export function fechaHora(iso) {
  return new Intl.DateTimeFormat('es-AR', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso))
}

/** Días enteros desde `iso` hasta ahora (positivo si ya pasó). */
export function diasDesde(iso) {
  return Math.floor((Date.now() - new Date(iso).getTime()) / DIA_MS)
}

/** "hoy", "ayer", "hace 5 días", "nunca". */
export function haceCuanto(iso) {
  if (!iso) return 'nunca'
  const dias = diasDesde(iso)
  if (dias <= 0) return 'hoy'
  if (dias === 1) return 'ayer'
  return `hace ${dias} días`
}

export function sinUso(club) {
  return !club.ultimo_login_en || diasDesde(club.ultimo_login_en) >= DIAS_SIN_USO
}

/** Texto corto sobre la prueba: "vence en 3 días", "vence hoy". */
export function vencimientoPrueba(club) {
  if (club.plan !== 'FREE' || !club.trial_expira_en) return null
  const dias = Math.ceil((new Date(club.trial_expira_en).getTime() - Date.now()) / DIA_MS)
  if (dias < 0) return `venció ${haceCuanto(club.trial_expira_en)}`
  if (dias === 0) return 'vence hoy'
  if (dias === 1) return 'vence mañana'
  return `vence en ${dias} días`
}

/** Nombre del club → subdominio sugerido ("Club Las Palmas" → "club-las-palmas"). */
export function sugerirSubdominio(nombre) {
  return nombre
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
}

/** Nombres legibles de las acciones del historial. */
export const ACCIONES = {
  CLUB_CREADO: 'Club creado',
  PLAN_BASICO_ACTIVADO: 'Plan Básico activado',
  CLUB_SUSPENDIDO: 'Club suspendido',
  CLUB_REACTIVADO: 'Club reactivado',
  PRUEBA_EXTENDIDA: 'Prueba extendida',
  NOTAS_EDITADAS: 'Notas editadas',
}
