import { useEffect, useRef } from 'react'

import './login-signup.css'

/**
 * Pantalla de acceso basada en "login-signup" de 21st.dev, pasada a JSX + CSS
 * plano y a los colores del sistema. Mantiene el fondo animado (líneas que se
 * dibujan, partículas que suben y viñeta), el encabezado y la tarjeta que entra
 * desde abajo. Sin botones de OAuth ni "crear cuenta".
 *
 * Props: `marca` y `accion` (encabezado), `titulo`, `descripcion`,
 * `children` (el formulario) y `pie`.
 */
export default function LoginCardSection({ marca, accion, titulo, descripcion, children, pie }) {
  const canvasRef = useRef(null)

  // Partículas que suben lentamente por toda la pantalla.
  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return

    // Con movimiento reducido siguen, pero a la mitad de velocidad.
    const factor = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.5 : 1
    let particulas = []
    let raf = 0

    const ajustarTamano = () => {
      canvas.width = window.innerWidth
      canvas.height = window.innerHeight
    }

    const crear = () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      v: (Math.random() * 0.25 + 0.05) * factor,
      o: Math.random() * 0.35 + 0.15,
    })

    const iniciar = () => {
      const cantidad = Math.floor((canvas.width * canvas.height) / 9000)
      particulas = Array.from({ length: cantidad }, crear)
    }

    const dibujar = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      for (const p of particulas) {
        p.y -= p.v
        if (p.y < 0) {
          p.x = Math.random() * canvas.width
          p.y = canvas.height + Math.random() * 40
          p.v = (Math.random() * 0.25 + 0.05) * factor
          p.o = Math.random() * 0.35 + 0.15
        }
        ctx.fillStyle = `rgba(238, 242, 245, ${p.o})`
        ctx.fillRect(p.x, p.y, 0.7, 2.2)
      }
      raf = requestAnimationFrame(dibujar)
    }

    const alRedimensionar = () => {
      ajustarTamano()
      iniciar()
    }

    ajustarTamano()
    iniciar()
    raf = requestAnimationFrame(dibujar)
    window.addEventListener('resize', alRedimensionar)
    return () => {
      window.removeEventListener('resize', alRedimensionar)
      cancelAnimationFrame(raf)
    }
  }, [])

  return (
    <section className="ls">
      <div className="ls-vineta" aria-hidden="true" />

      <div className="ls-lineas" aria-hidden="true">
        <div className="ls-h" />
        <div className="ls-h" />
        <div className="ls-h" />
        <div className="ls-v" />
        <div className="ls-v" />
        <div className="ls-v" />
      </div>

      <canvas ref={canvasRef} className="ls-particulas" aria-hidden="true" />

      <header className="ls-cabecera">
        <span className="ls-marca">{marca}</span>
        {accion}
      </header>

      <div className="ls-centro">
        <div className="ls-tarjeta">
          <div className="ls-tarjeta-cabecera">
            <h1 className="ls-titulo">{titulo}</h1>
            {descripcion && <p className="ls-descripcion">{descripcion}</p>}
          </div>
          <div className="ls-tarjeta-contenido">{children}</div>
          {pie && <div className="ls-tarjeta-pie">{pie}</div>}
        </div>
      </div>
    </section>
  )
}
