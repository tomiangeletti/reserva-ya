# Reservas ya

Reservas ya es un sistema web de reservas que armé para clubes de pádel y, en
general, para cualquier negocio que trabaje con turnos. Es **multi-club**:
cada club tiene su propio subdominio, su configuración y su panel de
administración. Los jugadores ven la disponibilidad y reservan sin crearse una
cuenta, y el club maneja reservas, canchas y turnos desde su panel.

> Uso este README como documentación técnica: cómo está armado el proyecto,
> cómo lo levanto y cómo le agrego cosas. Las decisiones de producto están en
> [PLAN.md](PLAN.md) y el deploy, en [docs/DEPLOY.md](docs/DEPLOY.md).

## Índice

- [Funcionalidades](#funcionalidades)
- [Stack](#stack)
- [Cómo funciona por dentro](#cómo-funciona-por-dentro)
- [Estructura del proyecto](#estructura-del-proyecto)
- [Requisitos](#requisitos)
- [Ejecución con Docker](#ejecución-con-docker)
- [Desarrollo local](#desarrollo-local)
- [Panel interno de la plataforma](#panel-interno-de-la-plataforma)
- [Comandos de gestión de clubes](#comandos-de-gestión-de-clubes)
- [Rutas del frontend](#rutas-del-frontend)
- [API](#api)
- [Diseño y estilos](#diseño-y-estilos)
- [Cómo agrego cosas](#cómo-agrego-cosas)
- [Ramas y flujo de trabajo](#ramas-y-flujo-de-trabajo)
- [Calidad y CI](#calidad-y-ci)
- [Deploy](#deploy)
- [Configuración y seguridad](#configuración-y-seguridad)
- [Estado del proyecto](#estado-del-proyecto)

## Funcionalidades

**Página pública de reservas** (`/reservar`, mobile-first)

- El jugador elige fecha, deporte (si el club tiene más de uno), cancha y
  horario. Precio, seña y duración salen de la cancha que eligió.
- Los días que el club no abre aparecen como "Cerrado" y no se pueden elegir.
- Reserva con nombre y WhatsApp, sin cuenta.
- La reserva queda `PENDIENTE` durante 30 minutos hasta que el club confirma la
  seña; si nadie la confirma, vence sola y el horario se libera.
- Un botón de WhatsApp con el mensaje ya escrito para mandar el comprobante.

**Panel de administración** (`/admin`, pensado para escritorio)

- Dashboard: KPIs del día, qué pasa en cada cancha en este momento, reservas
  por confirmar, lo que queda del día y una consola de actividad. Se refresca
  cada 30 segundos.
- Reservas: listado con filtros y búsqueda, confirmar o cancelar, y link de
  WhatsApp para escribirle al cliente.
- Canchas: grilla por día con su propio calendario y bloqueos puntuales. Si hay
  canchas con horarios distintos (por ejemplo pádel de 90 minutos y fútbol de
  60), muestro una tabla por grupo.
- Configuración: el logo y hasta 5 fotos del club, las canchas (nombre,
  deporte, precio, precio dinámico, seña, horario y duración del turno de cada
  una; alta y desactivación), los días de apertura del club, los datos del club
  (dirección, alias, WhatsApp) y los turnos fijos.
- Login con "Recordarme" (si se destilda, la sesión se cierra al cerrar el
  navegador), y recuperación y cambio de contraseña por email.
- Página de ayuda.

**Logo de cada club:** se muestra en la página de reservas, en el login y en
el sidebar del panel, y en la ficha del club en el panel interno. Si el club no
tiene, quedan las iniciales o la marca de Reservas ya.

**Fotos de cada club:** hasta 5, que el admin sube, borra y ordena en
Configuración (la primera es la portada). En la página de reservas aparecen en
un carrusel compacto arriba del paso 1, con flechas y puntitos como Instagram
web y swipe en el celular. Sin fotos no se muestra nada.

**Panel interno de la plataforma** (`panel.<dominio>`, solo para mí)

- Listado de clubes con el estado de la suscripción, el último acceso del admin
  y las reservas de los últimos 30 días, con filtros y búsqueda.
- Alta de clubes con contraseña temporal y un mensaje listo para mandarle al
  dueño.
- Ficha de cada club: activar Básico, extender la prueba, suspender,
  reactivar, notas internas, historial de cambios y eliminar el club.

**Plataforma**

- Multi-club por subdominio, con suscripción por club (`FREE` con 14 días de
  prueba o `BASICO`) y estados `TRIAL`, `ACTIVO`, `EXPIRADO` y `SUSPENDIDO`.
- Una restricción en la base impide dos reservas en el mismo turno.
- Migraciones versionadas con Alembic.

## Stack

- **Backend:** FastAPI, SQLAlchemy 2, Pydantic 2, Alembic, PostgreSQL,
  APScheduler (vencimiento de reservas) y Resend (emails).
- **Frontend:** React 19, React Router, Vite y lucide-react (íconos).
- **Infraestructura:** Docker Compose, PostgreSQL 16 y Nginx en desarrollo. En
  producción: frontend en Vercel, backend en Render, base en Supabase, logos y
  backups en Cloudflare R2.

## Cómo funciona por dentro

### Multi-club (tenants)

Cada request se asocia a un club según el subdominio del `Host`
(`{subdominio}.{TENANT_BASE_DOMAIN}`). De eso se encarga
[backend/app/tenant.py](backend/app/tenant.py):

- `PublicTenant`: para los endpoints públicos. Devuelve 404 si el club no
  existe, está suspendido o se le venció la prueba.
- `AdminTenant`: para los endpoints del panel. Además valida el JWT y que el
  token se use en el subdominio de su propio club (si no, 401).

**Mi regla de oro:** toda consulta a la base filtra por
`club_id == tenant.club.id`. Todas las tablas con datos de un club (canchas,
reservas, turnos fijos, bloqueos puntuales, configuración) tienen `club_id`.

En el frontend, [frontend/src/api/club.jsx](frontend/src/api/club.jsx)
(`ClubProvider` / `useClub`) consulta `/api/config` al arrancar. Si el club no
está disponible, la app muestra solo un aviso genérico.

### Panel interno (plataforma)

El subdominio `panel` (configurable con `PLATAFORMA_SUBDOMINIO`) está
reservado: ningún club puede usarlo, y es el único host donde responden los
endpoints `/api/plataforma/*`. Desde el subdominio de un club devuelven 404.

- Los usuarios del panel tienen su propia tabla (`plataforma_usuarios`),
  separada de la de administradores de club.
- Los JWT llevan un `scope`: `club` o `plataforma`. Un token de club no sirve
  en el panel y al revés
  ([backend/app/plataforma_auth.py](backend/app/plataforma_auth.py)).
- La sesión del panel dura 4 horas (`PLATAFORMA_JWT_EXPIRE_MINUTES`) y se
  guarda en `sessionStorage`, así que se cierra al cerrar el navegador.
- Cada acción sobre un club queda registrada en `plataforma_acciones` (quién,
  qué y cuándo).

En el frontend, [App.jsx](frontend/src/App.jsx) mira el hostname: si empieza
con `panel.`, monta `PlataformaApp` en lugar de la app de los clubes.

### Disponibilidad

[backend/app/slots.py](backend/app/slots.py) calcula los turnos de cada día a
partir de la apertura, el cierre y la duración del turno **de cada cancha**
(`horas_de_cancha`). Un turno está libre si no tiene una reserva activa
(`PENDIENTE` o `CONFIRMADA`), ni un turno fijo para ese día de la semana, ni un
bloqueo puntual. Las canchas se ordenan por deporte y después por nombre de
forma "natural" (Cancha 2 antes que Cancha 10).

**Días de apertura.** Cada club elige qué días de la semana abre (tabla
`dias_apertura`, un registro por club y día, 0 = domingo como en los turnos
fijos). Un día sin registro cuenta como abierto, así que un club que nunca lo
configuró abre todos los días. Un día cerrado no ofrece turnos en
`/api/disponibilidad` (devuelve una lista vacía) y el backend rechaza con un 400
las reservas y los turnos fijos nuevos en ese día. Cerrar un día **no** cancela
ni modifica las reservas, turnos fijos y bloqueos que ya existían: siguen
apareciendo en la grilla del admin. El club tiene que abrir al menos un día.
`frontend/src/utils/grilla.js` (`clubAbreEl`) replica la regla.

El precio y la seña también son de la cancha. Al crear una reserva los copio a
la reserva, así que cambiarlos no afecta a las que ya existen. Una cancha con
seña 0 no pide seña: sus reservas nacen CONFIRMADAS y no vencen. Las columnas de
precio y horario de `configuracion_club` quedaron sin uso desde la migración
`e5a7c9b1d3f2`, que las copió a cada cancha; lo mismo `adicional_pelotas`, que
se sacó del producto. Las voy a borrar más adelante.

**Precio dinámico.** Una cancha puede tener un segundo precio que rige a partir
de una hora (por ejemplo $60.000, y desde las 18:00 $75.000). Son dos columnas
nullable de `canchas`, `precio_desde_hora` y `precio_diferencial`: está
habilitado cuando las dos tienen valor. Hay una sola franja por cancha y la seña
no cambia. Cada turno cobra según su **hora de inicio**: si arranca en la hora
"a partir de" o después, el precio diferencial; si no, el normal. "Después" es
en el orden de la grilla, así que un turno pasada la medianoche cuenta como
posterior a cualquier hora de la tarde. La regla está en un solo lugar,
`precio_del_turno()` de `slots.py`: la usan la reserva (`precio_cancha`), la
disponibilidad pública y la grilla del admin, que devuelven el `precio` de cada
turno, así que el frontend no lo recalcula. La hora "a partir de" tiene que ser
el inicio de un turno de la grilla y no puede ser el primero (sería un precio
único); un cambio de horario que la deja fuera de la grilla se rechaza con un 400.
En `PATCH /api/canchas/{id}`, mandar los dos campos en `null` lo deshabilita
(en el resto de los campos un `null` se ignora).

Para no romper nada, el backend rechaza con un 409:

- cambiar el horario o la duración de una cancha si deja afuera reservas
  activas o turnos fijos que no encajan en la grilla nueva;
- desactivar una cancha con reservas activas desde hoy, o la última cancha
  activa del club.

### Logos y archivos subidos

[backend/app/logos.py](backend/app/logos.py) nunca guarda el archivo tal como
llega: lo abre con Pillow (si no es una imagen válida, lo rechaza), recorta el
margen transparente, lo achica a 512 px como máximo y lo convierte a WebP. Así
no queda metadata y todos los logos pesan poco. Acepta PNG, JPG, WebP y GIF de
hasta 2 MB; SVG no, porque puede llevar scripts.

[backend/app/storage.py](backend/app/storage.py) tiene dos almacenamientos con
la misma interfaz, que elijo con `STORAGE_BACKEND`:

- `local` (por defecto): guarda en `backend/media/`. Para desarrollo y Docker.
- `s3`: Cloudflare R2 (o cualquier servicio compatible con S3), en un bucket
  privado. Es el de producción: el disco de Render se borra en cada deploy,
  así que en producción con `local` las subidas responden 503.

Los archivos los sirve el backend en `/api/media/...`, sin depender del club
del subdominio (el panel interno también los muestra). Cada logo nuevo tiene un
nombre único, así que se cachean para siempre; al reemplazarlo o quitarlo,
borro el anterior.

Las fotos del club siguen el mismo camino con
[backend/app/fotos.py](backend/app/fotos.py): JPG, PNG o WebP de hasta 10 MB,
enderezadas según el EXIF, achicadas a 1600 px de lado como máximo y
reconvertidas a WebP (sin metadata). Se guardan en
`clubs/{club_id}/foto-{token}.webp` y la tabla `fotos_club` anota la clave y
el `orden` (0 = portada). El tope de 5 por club lo garantiza la base: `orden`
va de 0 a 4 (`ck_fotos_club_orden`) y es único por club
(`uq_fotos_club_club_orden`, diferido para poder reordenar en una transacción).
Además, subir, borrar y reordenar bloquean la fila del club
(`SELECT ... FOR UPDATE`) antes de contar, así dos subidas a la vez no pasan
el tope. Al borrar una foto o el club, se borran también sus archivos.

### Estados de una reserva

```text
PENDIENTE ──(el admin confirma la seña)──> CONFIRMADA
    │
    ├──(pasan 30 min)──> EXPIRADA      (scheduler.py lo revisa cada minuto)
    └──(el admin cancela)──> CANCELADA

Si la cancha tiene seña 0, la reserva arranca directamente en CONFIRMADA.
```

### Sesión del admin

El login devuelve un JWT y guarda la fecha en `ultimo_login_en` (la veo en el
panel interno). El frontend guarda el token en `localStorage` si se tildó
"Recordarme" o en `sessionStorage` si no
([frontend/src/api/client.js](frontend/src/api/client.js)), y `apiFetch` lo
manda como `Authorization: Bearer <token>` en cada llamada.

## Estructura del proyecto

```text
.
├── backend/
│   ├── app/
│   │   ├── routers/              # endpoints (un archivo por recurso)
│   │   │   ├── plataforma.py     #   panel interno: clubes y suscripciones
│   │   │   ├── auth.py           #   login, /me, recuperación de contraseña
│   │   │   ├── canchas.py        #   canchas (público)
│   │   │   ├── canchas_admin.py  #   ABM de canchas, grilla, turnos fijos, bloqueos
│   │   │   ├── config.py         #   datos del club
│   │   │   ├── disponibilidad.py #   turnos libres (público)
│   │   │   ├── fotos.py          #   fotos del club (subir, borrar, ordenar)
│   │   │   ├── media.py          #   sirve los logos y fotos guardados
│   │   │   └── reservas.py       #   crear, listar, confirmar, cancelar
│   │   ├── commands/             # gestión de clubes y usuarios del panel por consola
│   │   ├── main.py               # app FastAPI, routers, scheduler y /api/health
│   │   ├── models.py             # modelos SQLAlchemy
│   │   ├── schemas.py            # validación Pydantic (entrada y salida)
│   │   ├── tenant.py             # resolución del club por subdominio
│   │   ├── plataforma_auth.py    # host y sesión del panel interno
│   │   ├── club_service.py       # alta de clubes y validaciones compartidas
│   │   ├── deps.py               # dependencias de FastAPI
│   │   ├── security.py           # JWT, bcrypt y tokens de recuperación
│   │   ├── email_utils.py        # envío de emails
│   │   ├── logos.py              # validación y procesamiento de logos
│   │   ├── fotos.py              # validación y procesamiento de fotos del club
│   │   ├── storage.py            # almacenamiento de archivos (disco o R2)
│   │   ├── slots.py              # disponibilidad y grilla de turnos
│   │   ├── scheduler.py          # vencimiento automático de reservas
│   │   ├── seed.py               # club demo para desarrollo
│   │   ├── serve.py              # arranque de producción (IPv4 + IPv6, un proceso)
│   │   └── config.py             # configuración desde variables de entorno
│   ├── alembic/versions/         # migraciones
│   ├── requirements.txt
│   ├── Dockerfile
│   ├── entrypoint.sh             # espera la base y corre las migraciones
│   ├── railway.json              # config del servicio en Railway (alternativa)
│   └── .env.production.example   # variables de producción (plantilla)
├── frontend/
│   ├── src/
│   │   ├── App.jsx               # rutas
│   │   ├── index.css             # tokens de color y estilos globales
│   │   ├── api/
│   │   │   ├── client.js         #   apiFetch y manejo del token
│   │   │   ├── auth.jsx          #   AuthProvider / useAuth
│   │   │   └── club.jsx          #   ClubProvider / useClub
│   │   ├── pages/                # estado y llamadas a la API de cada sección
│   │   │   ├── admin/            #   Dashboard, Reservas, Canchas, Configuración, Login...
│   │   │   ├── plataforma/       #   panel interno (app, layout, clubes, ficha, alta)
│   │   │   ├── reservar/
│   │   │   ├── privacidad/
│   │   │   └── notfound/
│   │   ├── components/           # piezas visuales agrupadas por pantalla
│   │   │   ├── AdminLayout/  DashboardPage/  ReservasPage/  CanchasPage/
│   │   │   ├── ConfiguracionPage/  ReservarPage/  LoginPage/  PlataformaPage/  ...
│   │   │   └── ui/               #   genéricos: botón, selector de fecha, login, logo, 404
│   │   └── utils/
│   │       ├── grilla.js         #   horarios de una cancha (igual que el backend)
│   │       ├── tiempo.js         #   fechas relativas, hoy, reloj (useAhora)
│   │       └── whatsapp.js       #   links wa.me con mensaje prellenado
│   ├── package.json
│   ├── Dockerfile
│   ├── vercel.json               # deploy en Vercel: rewrite de /api a Render
│   ├── railway.json
│   └── nginx/default.conf.template  # Docker: sirve el build y pasa /api al backend
├── ops/backup/                   # backup diario de Postgres a Cloudflare R2
├── docs/DEPLOY.md                # deploy en Vercel + Render + Supabase
├── docs/DEPLOY-RAILWAY.md        # alternativa con todo en Railway
├── render.yaml                   # blueprint del backend en Render
├── docker-compose.yml            # PostgreSQL, API y frontend
├── .env.example                  # variables para Docker
├── .github/workflows/ci.yml      # lint y build del frontend, compilación del backend
├── .github/workflows/backup.yml  # backup diario de la base a Cloudflare R2
├── PLAN.md                       # alcance y decisiones de producto
├── SECURITY.md                   # recomendaciones de seguridad
└── LICENSE
```

**Convención del frontend:** las páginas (`pages/`) coordinan el estado, las
llamadas a la API y los eventos; los componentes (`components/`) solo reciben
datos y callbacks por props. Cada página tiene su `.css` al lado.

## Requisitos

Para desarrollar en local necesito Python 3.11+, Node.js 22+ y npm. Para
levantar todo de una, Docker Desktop con Compose.

## Ejecución con Docker

```powershell
Copy-Item .env.example .env
# En .env: contraseña de PostgreSQL, JWT_SECRET y ADMIN_PASSWORD
docker compose up --build
```

- Frontend: <http://localhost:8080>
- API: <http://localhost:8000>
- Swagger: <http://localhost:8000/docs>
- PostgreSQL: `localhost:5433`

El backend aplica las migraciones al arrancar. Los clubes no se crean solos:
los doy de alta desde el [panel interno](#panel-interno-de-la-plataforma). Los
datos quedan en el volumen `pgdata`.

```powershell
docker compose down        # detiene los servicios y conserva los datos
docker compose down -v     # detiene los servicios y borra la base local
```

## Desarrollo local

### 1. Base de datos

Uso el PostgreSQL de Docker (SQLite no está soportado). Desde la raíz, con el
`.env` de la raíz creado:

```powershell
docker compose up -d db
```

La contraseña de `POSTGRES_PASSWORD` del `.env` de la raíz tiene que coincidir
con la de `DATABASE_URL` en `backend/.env`.

### 2. Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
# En .env: DATABASE_URL con el usuario y la contraseña del .env de la raíz
alembic upgrade head
uvicorn app.main:app --reload
```

La API queda en <http://localhost:8000>. `backend/.env` es local y no se sube
al repositorio.

### 3. Club de prueba (seed)

Solo para desarrollo. Con `SEED_DEMO=true` en `backend/.env`:

```powershell
python -m app.seed
```

Crea el club demo `el-tunel` con suscripción Free, un administrador, la
configuración y tres canchas. Lo puedo correr varias veces sin duplicar datos.
No es para clubes reales.

### 4. Frontend

En otra terminal:

```powershell
cd frontend
npm ci
npm run dev
```

El proxy de Vite manda `/api` al backend local.

### 5. Mi usuario del panel interno

El primer usuario del panel lo creo por consola. La contraseña se pide sin
mostrarla y tiene que tener al menos 12 caracteres:

```powershell
python -m app.commands.create_platform_user --email <mi-email> --name "<mi nombre>"
```

Después entro en <http://panel.localhost:5173>.

### 6. Abrir un club en el navegador

En local el dominio base es `localhost` (`TENANT_BASE_DOMAIN=localhost`). Los
navegadores resuelven cualquier `*.localhost` a `127.0.0.1`, así que no hace
falta tocar el archivo `hosts`:

```text
http://el-tunel.localhost:5173/reservar
http://el-tunel.localhost:5173/admin/login
```

Si el club no existe, está suspendido o se le venció la prueba, la app muestra
"Este club no está disponible actualmente". Para probar la API sin navegador:

```powershell
curl.exe -i -H "Host: el-tunel.localhost" http://localhost:8000/api/canchas
```

## Panel interno de la plataforma

Es como gestiono los clubes en el día a día. Entro en `panel.<dominio>` (en
local, <http://panel.localhost:5173>) con el usuario que creé con
`create_platform_user`.

| Pantalla | Qué hace |
|---|---|
| Clubes | Resumen (total, en prueba, activos, vencidos o suspendidos, sin uso hace 7+ días) y tabla con filtros y búsqueda. |
| Nuevo club | Crea el club, su suscripción, la configuración inicial, las canchas y el admin. Genera una contraseña temporal que se ve una sola vez, con un botón para copiar el mensaje para el dueño. |
| Ficha del club | La suscripción con sus acciones, el uso de los últimos 30 días, los datos del admin, la configuración y las canchas del club, notas internas e historial. |

Cómo funcionan las acciones:

- **Activar Básico:** pasa el club a plan Básico activo, sin vencimiento.
- **Extender prueba:** suma de 1 a 90 días a un club Free. Si la prueba ya
  venció, cuenta desde hoy. No reactiva un club suspendido.
- **Suspender:** la página de reservas y el panel del club muestran "no
  disponible" hasta que lo reactive.
- **Reactivar:** un Básico vuelve a activo; un Free vuelve a prueba solo si no
  venció (si venció, primero extiendo la prueba o activo el Básico).
- **Eliminar:** borra el club con todo lo suyo (admin, canchas, configuración,
  logo, reservas, turnos fijos, bloqueos e historial) y deja libre el
  subdominio. No se puede deshacer: para confirmar hay que escribir el
  subdominio, y el backend lo vuelve a validar. Como el historial se borra con
  el club, queda registrado en el log del backend quién lo eliminó. Para un
  club que solo deja de pagar conviene suspenderlo: así no se pierden sus
  datos.

## Comandos de gestión de clubes

Lo mismo se puede hacer por consola, por ejemplo en un servidor sin acceso al
panel, pero lo que hago por consola no queda en el historial del panel. Los
comandos se corren desde `backend` con el entorno virtual activado. Cada uno es
una transacción: si falla, no deja nada a medias.

### Crear un club

```powershell
python -m app.commands.create_club `
  --name "Club Las Palmas" `
  --subdomain las-palmas `
  --username admin `
  --email admin@clublaspalmas.com `
  --plan FREE
```

Si no paso `--password`, el comando la pide sin mostrarla; mejor así, porque
como argumento queda en el historial de la terminal. `FREE` crea una prueba de
14 días; `BASICO` lo activa directamente.

```text
--courts N       cantidad de canchas, por defecto 3
--address TEXT   dirección inicial
--alias TEXT     alias de transferencia inicial
--price NUMBER   precio de cada cancha, por defecto 30000.00
--deposit NUMBER monto de seña, por defecto 5000.00
--open HH:MM     hora de apertura, por defecto 09:00
--close HH:MM    hora de cierre, por defecto 23:00
--duration N     duración de cada turno en minutos, por defecto 90
```

Precio, seña, horario y duración se cargan en todas las canchas, como "Pádel".
Después el club puede cambiar cada una y agregar otras desde Configuración.

El subdominio solo admite minúsculas, números y guiones. El club queda en
`{subdominio}.reservas-ya.com.ar`.

### Activar, suspender y reactivar

```powershell
python -m app.commands.activate_basic --subdomain las-palmas
python -m app.commands.suspend_club --subdomain las-palmas
python -m app.commands.reactivate_club --subdomain las-palmas
```

Un Básico suspendido vuelve a `ACTIVO`. Un Free suspendido vuelve a `TRIAL`
solo si la prueba no venció; si venció, primero activo el Básico.

En Docker son los mismos comandos con
`docker compose exec backend python -m app.commands.<comando> ...`.

## Rutas del frontend

| Ruta | Página | Acceso |
|---|---|---|
| `/reservar` | `pages/reservar/ReservarPage.jsx` | público |
| `/privacidad` | `pages/privacidad/PrivacidadPage.jsx` | público |
| `/admin/login` | `pages/admin/LoginPage.jsx` | público |
| `/recuperar-password`, `/reset-password?token=...` | `pages/admin/PasswordResetPage.jsx` | público |
| `/admin` | `pages/admin/DashboardPage.jsx` | admin |
| `/admin/reservas` | `pages/admin/ReservasPage.jsx` | admin |
| `/admin/canchas` | `pages/admin/CanchasPage.jsx` | admin |
| `/admin/config` | `pages/admin/ConfiguracionPage.jsx` | admin |
| `/admin/cambiar-password` | `pages/admin/CambiarPasswordPage.jsx` | admin |
| `/admin/ayuda` | `pages/admin/AyudaPage.jsx` | admin |

Las rutas `/admin/*` se renderizan dentro de `AdminLayout` (sidebar más
contenido) y mandan al login si no hay sesión.

En el subdominio `panel` las rutas son otras
([PlataformaApp.jsx](frontend/src/pages/plataforma/PlataformaApp.jsx)):

| Ruta | Página |
|---|---|
| `/login` | `pages/plataforma/PlataformaLoginPage.jsx` |
| `/` | `pages/plataforma/ClubesPage.jsx` |
| `/clubes/nuevo` | `pages/plataforma/NuevoClubPage.jsx` |
| `/clubes/:id` | `pages/plataforma/ClubDetallePage.jsx` |

## API

Todo cuelga de `/api`. Con el backend levantado en desarrollo, la
documentación interactiva está en `/docs` (en producción la desactivo).

| Método | Ruta | Acceso | Para qué |
|---|---|---|---|
| GET | `/api/health` | público | healthcheck (verifica la base) |
| GET | `/api/config` | público | datos del club con `logo_url`, `dias_abiertos` y `fotos` (URLs ordenadas) (el admin también puede hacer `PATCH`) |
| GET | `/api/media/clubs/{id}/logo-{token}.webp` | público | logo de un club |
| GET | `/api/media/clubs/{id}/foto-{token}.webp` | público | foto de un club |
| GET | `/api/canchas` | público | canchas activas (con `precio_desde_hora` y `precio_diferencial`) |
| GET | `/api/disponibilidad` | público | turnos libres de un día, con el `precio` de cada turno |
| POST | `/api/reservas` | público | crear una reserva pendiente |
| POST | `/api/auth/login` | público | obtener el JWT |
| POST | `/api/auth/forgot-password` | público | enviar el email de recuperación |
| POST | `/api/auth/password/reset` | público | definir la contraseña nueva con el token |
| GET | `/api/auth/me` | admin | datos del admin logueado |
| POST | `/api/config/logo` | admin | subir o reemplazar el logo (multipart, campo `archivo`) |
| DELETE | `/api/config/logo` | admin | quitar el logo |
| PUT | `/api/config/dias-apertura` | admin | días que abre el club (`{"dias_abiertos": [1, 2, 3, 4, 5, 6]}`, 0 = domingo) |
| GET | `/api/config/fotos` | admin | fotos del club (`id`, `url`, `orden`) |
| POST | `/api/config/fotos` | admin | subir una foto (multipart, campo `archivo`; máximo 5 por club) |
| PUT | `/api/config/fotos/orden` | admin | reordenar: `{ "ids": [...] }` con todas las fotos del club |
| DELETE | `/api/config/fotos/{id}` | admin | borrar una foto (y su archivo) |
| GET | `/api/reservas?filtro=&busqueda=` | admin | listar (`hoy`, `proximas` o `todas`) |
| GET | `/api/reservas/pendientes/count` | admin | cantidad de pendientes |
| PATCH | `/api/reservas/{id}/confirmar` | admin | confirmar la seña |
| PATCH | `/api/reservas/{id}/cancelar` | admin | cancelar |
| GET | `/api/canchas/grilla?fecha=` | admin | grilla de todas las canchas (cada slot con su `precio`) |
| GET | `/api/canchas/todas` | admin | canchas, también las desactivadas |
| POST | `/api/canchas` | admin | crear una cancha con su configuración |
| PATCH | `/api/canchas/{id}` | admin | editar o desactivar (`activo`) una cancha; `precio_desde_hora` y `precio_diferencial` en `null` deshabilitan el precio dinámico |
| GET/POST/PATCH/DELETE | `/api/turnos-fijos` | admin | turnos fijos recurrentes |
| GET/POST/DELETE | `/api/bloqueos-puntuales` | admin | bloqueos de un turno puntual |

El cambio de contraseña desde el panel usa el mismo link por email que la
recuperación: no hay un endpoint para cambiarla con la sesión iniciada.

Endpoints del panel interno (solo en el subdominio `panel`, con token de
plataforma):

| Método | Ruta | Para qué |
|---|---|---|
| POST | `/api/plataforma/auth/login` | obtener el JWT (`email`, `password`) |
| GET | `/api/plataforma/auth/me` | usuario logueado |
| GET | `/api/plataforma/clubes` | listado con estado y uso |
| POST | `/api/plataforma/clubes` | crear club (devuelve la contraseña temporal) |
| GET | `/api/plataforma/clubes/{id}` | ficha completa con logo, canchas e historial |
| POST | `/api/plataforma/clubes/{id}/activar-basico` | activar plan Básico |
| POST | `/api/plataforma/clubes/{id}/extender-prueba` | sumar días (`dias`) |
| POST | `/api/plataforma/clubes/{id}/suspender` | suspender |
| POST | `/api/plataforma/clubes/{id}/reactivar` | reactivar |
| PATCH | `/api/plataforma/clubes/{id}/notas` | guardar notas internas |
| POST | `/api/plataforma/clubes/{id}/eliminar` | eliminar el club (`confirmacion` = su subdominio) |

## Diseño y estilos

- Los colores son **tokens** en `:root` de
  [frontend/src/index.css](frontend/src/index.css) (`--bg`, `--panel`,
  `--border`, `--text`, `--accent`, `--success`, `--danger`, etc.). En los
  `.css` de las páginas no uso colores sueltos: siempre `var(--token)`.
- La estética es tecnológica y minimalista, con los colores del sistema e
  íconos de `lucide-react`.
- El panel de administración se usa en una PC del club, así que lo optimizo
  para escritorio. La página `/reservar` es mobile-first.
- Los componentes reutilizables (botón, selector de fecha, etc.) están en
  `components/ui/`. Antes de crear uno nuevo, me fijo si ya existe ahí.

## Cómo agrego cosas

### Un endpoint nuevo

1. Defino los esquemas de entrada y salida en `schemas.py`.
2. Agrego la función en el router que corresponda, o creo uno en `routers/` y
   lo registro en `main.py` con `prefix="/api"`.
3. Pido el tenant como dependencia (`AdminTenant` para el panel,
   `PublicTenant` para lo público) y **filtro siempre por `tenant.club.id`**.
4. Lo pruebo en `/docs` o con `curl.exe` usando el header `Host` del club.

### Un campo o una tabla nueva en la base

1. Modifico `models.py`. Si es un dato de un club, lleva `club_id`.
2. Genero y aplico la migración:

   ```powershell
   cd backend
   alembic revision --autogenerate -m "descripcion del cambio"
   alembic upgrade head
   ```

3. Reviso el archivo generado en `alembic/versions/` antes de commitear:
   autogenerate no detecta todo (por ejemplo, cambios en un `CheckConstraint`).

No uso `create_all`: todos los entornos se sincronizan con
`alembic upgrade head`. En producción las migraciones corren mientras la
versión anterior sigue atendiendo, así que las hago compatibles hacia atrás.

### Una pantalla nueva en el panel

1. Creo `pages/admin/MiPagina.jsx` y `MiPagina.css`.
2. Si tiene piezas visuales, van en `components/MiPagina/`.
3. Registro la ruta dentro de `<Route path="/admin">` en `App.jsx`.
4. Agrego el link en `components/AdminLayout/AdminSidebar.jsx`.
5. Llamo a la API con `apiFetch('/ruta')`; el token se agrega solo.

## Ramas y flujo de trabajo

- `main`: lo que está (o va a estar) en producción. Vercel y Render despliegan
  cada push a `main`, así que no trabajo directo acá.
- `dev`: integración. Junto acá lo terminado antes de pasarlo a `main`.
- Ramas de trabajo: salen de `dev` con un nombre descriptivo
  (`feat/panel-interno`, `fix/grilla-domingos`) y vuelven a `dev` por pull
  request.
- Cuando `dev` está probado, abro un pull request de `dev` a `main`.

```powershell
git checkout dev
git pull
git checkout -b feat/mi-cambio
# ...trabajar y commitear...
git push -u origin feat/mi-cambio
```

## Calidad y CI

```powershell
cd frontend
npm run lint
npm run build
```

```powershell
cd backend
python -m compileall app
```

GitHub Actions ([ci.yml](.github/workflows/ci.yml)) corre estos mismos
chequeos en cada push y pull request. El backend todavía no tiene tests
automatizados.

## Deploy

El frontend va en Vercel, el backend en Render (el único servicio pago, unos
USD 7 por mes) y la base en Supabase. Los logos y los backups diarios, que
hace un workflow de GitHub Actions, van a Cloudflare R2. Como la API pasa por
un rewrite de Vercel, el backend toma el host del club de los headers
`X-Club-Host` / `X-Forwarded-Host` cuando `TRUST_FORWARDED_HOST=true`.

El paso a paso y cómo restaurar un backup están en
[docs/DEPLOY.md](docs/DEPLOY.md). La alternativa con todo en Railway está en
[docs/DEPLOY-RAILWAY.md](docs/DEPLOY-RAILWAY.md).

## Configuración y seguridad

Los valores sensibles van en variables de entorno. Nunca subo `.env`,
contraseñas, tokens ni datos de clientes; `.env.example` y
`backend/.env.production.example` son solo plantillas.

Fuera de desarrollo cambio siempre:

- `JWT_SECRET`, por un secreto aleatorio largo (en producción el backend no
  arranca con el de ejemplo);
- `ADMIN_PASSWORD`, por una contraseña fuerte y única;
- `POSTGRES_PASSWORD`, por una contraseña exclusiva del entorno.

Más detalles en [SECURITY.md](SECURITY.md).

## Estado del proyecto

Hoy está implementado el alcance de la v1 de [PLAN.md](PLAN.md), con
multi-club y suscripciones, el panel interno de la plataforma, la
configuración propia de cada cancha, el logo de cada club, el rediseño
completo del panel y de la página de reservas, y todo lo necesario para
desplegar en Vercel + Render + Supabase (o en Railway).

Lo próximo que tengo pensado:

- Color de acento por club en la página de reservas.
- Rebranding de la landing con el diseño nuevo y un club demo.
- Seña online con Mercado Pago, opcional por club.
- Tests del backend, límite de intentos de login y monitoreo.

## Licencia

El código está publicado bajo una licencia personalizada de derechos
reservados. Solo permite consultar, evaluar y hacer demostraciones del
proyecto. No permite usarlo comercialmente, redistribuirlo, modificarlo ni
crear trabajos derivados sin mi autorización previa y expresa. Ver
[LICENSE](LICENSE).
