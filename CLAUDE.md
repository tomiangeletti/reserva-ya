# CLAUDE.md

Guía para agentes que trabajan en **Reservas ya**: sistema web multi-club de reservas de turnos
para complejos deportivos (pádel, fútbol, tenis). La documentación técnica completa está en
[README.md](README.md); las decisiones de producto, en [PLAN.md](PLAN.md); el deploy, en
[docs/DEPLOY.md](docs/DEPLOY.md). Leé la sección del README que corresponda antes de tocar una zona.

## Stack

- **Backend** (`backend/`): Python 3.12, FastAPI, SQLAlchemy 2, Pydantic 2, Alembic, PostgreSQL,
  APScheduler, Resend.
- **Frontend** (`frontend/`): React 19 + Vite en **JavaScript** (`.jsx`), React Router, lucide-react,
  **CSS plano**. No hay TypeScript, Tailwind ni librerías de componentes: no las agregues.
- **Producción:** frontend en Vercel, backend en Render, base en Supabase, logos y backups en
  Cloudflare R2. Cada push a `main` se despliega solo.

## Comandos

Entorno: Windows. El venv del backend está en `backend/.venv`.

```powershell
# Base local (Docker)
docker compose up -d db

# Backend
cd backend
.\.venv\Scripts\Activate.ps1
alembic upgrade head
uvicorn app.main:app --reload          # http://localhost:8000, Swagger en /docs
python -m app.seed                      # club demo "el-tunel" (requiere SEED_DEMO=true)

# Frontend
cd frontend
npm run dev                             # http://el-tunel.localhost:5173/reservar
```

Verificación (es lo mismo que corre el CI en `.github/workflows/ci.yml`):

```powershell
cd frontend; npm run lint; npm run build
cd backend; python -m compileall app
```

**No hay tests automatizados** todavía (ni backend ni frontend). No digas que "pasan los tests":
decí qué verificaste (lint, build, compileall, prueba manual en `/docs` o con `curl.exe`).
Para probar la API sin navegador hay que mandar el host del club:
`curl.exe -H "Host: el-tunel.localhost" http://localhost:8000/api/canchas`.

## Reglas que no se pueden romper

1. **Multi-tenant.** Cada pedido se asocia a un club por subdominio (`backend/app/tenant.py`).
   Todo endpoint pide `PublicTenant` (público) o `AdminTenant` (panel del club) como dependencia y
   **toda consulta filtra por `club_id == tenant.club.id`**. Toda tabla con datos de un club lleva
   `club_id`. Un olvido acá expone datos de un club a otro: es el error más grave posible.
2. **Panel interno.** Los endpoints `/api/plataforma/*` solo responden en el subdominio `panel` y con
   token de scope `plataforma` (`backend/app/plataforma_auth.py`). Un token de club no sirve ahí ni al revés.
3. **Migraciones.** Nunca `create_all`. Cambio en `models.py` → `alembic revision --autogenerate -m "..."`,
   revisar el archivo generado a mano (autogenerate no detecta todo) y `alembic upgrade head`.
   Las migraciones tienen que ser compatibles hacia atrás: en producción corren mientras la versión
   anterior sigue atendiendo.
4. **Secretos.** Nunca subir `.env`, contraseñas, tokens ni datos de clientes.
   `docs/clientes-potenciales-la-plata.md` es privado y está en `.gitignore`.

## Dominio

- **Dinero:** pesos argentinos como `Decimal` / `Numeric(10, 2)` en la base (no centavos enteros).
  En el frontend llegan como string; convertí con `Number()` y cuidá `NaN`.
- **Precio, seña, horario y duración son de cada cancha** (`Cancha`), no del club. Al crear una
  reserva se copian a la `Reserva`, así que cambiar la cancha no afecta reservas existentes.
  Las columnas de precio y horario de `ConfiguracionClub` quedaron sin uso.
- **Estados de reserva:** `PENDIENTE` → `CONFIRMADA` (el admin confirma la seña) | `EXPIRADA`
  (30 min sin confirmar, lo hace `scheduler.py`) | `CANCELADA`. Una cancha con **seña 0** crea la
  reserva directamente `CONFIRMADA`, sin `expira_en`, y al jugador no se le muestran datos de pago.
- **Disponibilidad:** `backend/app/slots.py`. Un turno está ocupado por una reserva activa
  (`PENDIENTE`/`CONFIRMADA`), un turno fijo o un bloqueo puntual. `frontend/src/utils/grilla.js`
  replica la lógica de horarios: si cambiás una, cambiá la otra.
- **Suscripciones:** `FREE` (prueba de 14 días) o `BASICO`; estados `TRIAL`, `ACTIVO`, `EXPIRADO`,
  `SUSPENDIDO`. Un club no disponible responde 404 genérico.
- Los jugadores reservan **sin cuenta** (nombre + WhatsApp). La comunicación con ellos es por links
  `wa.me` (`frontend/src/utils/whatsapp.js`); no hay emails ni notificaciones automáticas al jugador.

## Convenciones de código

- **Idioma:** los nombres del dominio están en español (`Reserva`, `monto_senia`, `cancha_id`,
  `ReservarPage`) y así se siguen. Los textos para el usuario, en español rioplatense
  ("reservá", "tenés"). Comentarios en español.
- **Backend:** un router por recurso en `backend/app/routers/`, registrado en `main.py` con
  `prefix="/api"`. Esquemas de entrada/salida en `schemas.py`. Errores con `HTTPException` y
  `detail` en español, porque el frontend lo muestra tal cual.
- **Frontend:** `pages/` coordina estado, llamadas a la API y eventos; `components/<Pantalla>/`
  solo recibe datos y callbacks por props. Cada página tiene su `.css` al lado.
  Llamadas a la API siempre con `apiFetch` (`frontend/src/api/client.js`), que agrega el token y
  el header `X-Club-Host`.
- **Estilos:** colores solo como `var(--token)` definidos en `frontend/src/index.css`, nunca sueltos.
  Estética tech minimalista: superficies planas, bordes de 1px, radio de 8px, azul solo para lo
  elegido y la acción principal. Antes de crear un componente genérico, fijate en `components/ui/`.
- **Responsive:** `/reservar` es mobile-first (los jugadores reservan desde el celular).
  `/admin` y el panel interno son solo para escritorio: no gastes tiempo en su versión móvil.

## Flujo de trabajo

- `main` = producción (se despliega con cada push). No trabajes directo en `main`.
- Ramas `feat/...` o `fix/...` salen de `dev` y vuelven a `dev` por pull request; después `dev` → `main`.
- No hagas commit ni push salvo que te lo pidan. Mensajes de commit cortos, en español, con prefijo
  (`add:`, `fix:`, `docs:`, `refactor:`).
- Cambios mínimos y enfocados en lo pedido. Si encontrás otro problema, reportalo en vez de arreglarlo.
- Si cambiás algo que el README documenta (endpoints, rutas, comandos, estados), actualizá el README.
