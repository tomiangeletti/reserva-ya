# Reservas ya

Sistema web de reservas para clubes de pádel y otros negocios que trabajan con
turnos. Es **multi-club**: cada club tiene su propio subdominio, su
configuración y su panel de administración. Los jugadores consultan
disponibilidad y reservan sin crear una cuenta; el club gestiona reservas,
canchas y turnos desde el panel.

> Este README es la documentación técnica del proyecto: cómo está armado, cómo
> levantarlo y cómo agregarle cosas. Las decisiones de producto están en
> [PLAN.md](PLAN.md).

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
- [Guías para agregar cosas](#guías-para-agregar-cosas)
- [Ramas y flujo de trabajo](#ramas-y-flujo-de-trabajo)
- [Calidad y CI](#calidad-y-ci)
- [Configuración y seguridad](#configuración-y-seguridad)
- [Estado del proyecto](#estado-del-proyecto)

## Funcionalidades

**Página pública de reservas** (`/reservar`, mobile-first)

- Elegir fecha, deporte (si el club tiene más de uno), cancha y horario
  disponible. Precio, seña y duración son los de la cancha elegida.
- Reserva con nombre y WhatsApp, sin cuenta.
- La reserva queda `PENDIENTE` durante 30 minutos hasta que el club confirma la
  seña; si no se confirma, vence sola y el horario se libera.
- Botón de WhatsApp con mensaje prellenado para mandar el comprobante.

**Panel de administración** (`/admin`, pensado para escritorio)

- Dashboard: KPIs del día, canchas en este momento, reservas por confirmar,
  resto del día y consola de actividad. Se refresca cada 30 segundos.
- Reservas: listado con filtros y búsqueda, confirmar o cancelar, y link de
  WhatsApp para escribirle al cliente.
- Canchas: grilla por día con calendario propio y bloqueos puntuales. Si hay
  canchas con horarios distintos (por ejemplo pádel de 90 minutos y fútbol de
  60), se muestra una tabla por grupo.
- Configuración: canchas (nombre, deporte, precio, seña, horario y duración
  del turno de cada una; alta y desactivación), datos del club (dirección,
  alias, WhatsApp, adicional pelotas) y turnos fijos recurrentes.
- Login con opción "Recordarme" (si se destilda, la sesión se cierra al cerrar
  el navegador), recuperación y cambio de contraseña por email.
- Página de ayuda.

**Panel interno de la plataforma** (`panel.<dominio>`, uso propio)

- Listado de clubes con estado de suscripción, último acceso del admin y
  reservas de los últimos 30 días, con filtros y búsqueda.
- Alta de clubes con contraseña temporal y mensaje listo para mandarle al dueño.
- Ficha de cada club: activar Básico, extender la prueba, suspender, reactivar,
  notas internas e historial de cambios.

**Plataforma**

- Multi-club por subdominio, con suscripción por club (`FREE` con prueba de 14
  días o `BASICO`) y estados `TRIAL`, `ACTIVO`, `EXPIRADO`, `SUSPENDIDO`.
- Restricción en base de datos para evitar dos reservas en el mismo turno.
- Migraciones versionadas con Alembic.

## Stack

- **Backend:** FastAPI, SQLAlchemy 2, Pydantic 2, Alembic, PostgreSQL,
  APScheduler (vencimiento de reservas) y Resend (emails).
- **Frontend:** React 19, React Router, Vite, lucide-react (íconos).
- **Infraestructura:** Docker Compose, PostgreSQL 16 y Nginx.

## Cómo funciona por dentro

### Multi-club (tenants)

Cada request se asocia a un club según el subdominio del `Host`
(`{subdominio}.{TENANT_BASE_DOMAIN}`). Lo resuelve
[backend/app/tenant.py](backend/app/tenant.py):

- `PublicTenant`: para endpoints públicos. Devuelve 404 si el club no existe,
  está suspendido o su prueba venció.
- `AdminTenant`: para endpoints del panel. Además valida el JWT y que el admin
  pertenezca a ese mismo club.

**Regla de oro:** toda consulta a la base debe filtrar por
`club_id == tenant.club.id`. Todas las tablas con datos de un club (canchas,
reservas, turnos fijos, bloqueos puntuales, configuración) tienen `club_id`.

En el frontend, [frontend/src/api/club.jsx](frontend/src/api/club.jsx)
(`ClubProvider` / `useClub`) consulta `/api/config` al iniciar. Si el club no
está disponible, la app muestra solo un aviso genérico.

### Panel interno (plataforma)

El subdominio `panel` (configurable con `PLATAFORMA_SUBDOMINIO`) está
reservado: ningún club puede usarlo, y es el único host donde responden los
endpoints `/api/plataforma/*`. Desde el subdominio de un club devuelven 404.

- Los usuarios del panel están en su propia tabla (`plataforma_usuarios`), no
  en la de administradores de club.
- Los JWT llevan un `scope`: `club` o `plataforma`. Un token de un club no sirve
  en el panel y viceversa
  ([backend/app/plataforma_auth.py](backend/app/plataforma_auth.py)).
- La sesión del panel dura 4 horas (`PLATAFORMA_JWT_EXPIRE_MINUTES`) y se
  guarda en `sessionStorage`: se cierra al cerrar el navegador.
- Cada acción sobre un club queda en `plataforma_acciones` (quién, qué y cuándo).

En el frontend, [App.jsx](frontend/src/App.jsx) mira el hostname: si empieza
con `panel.` monta `PlataformaApp` en lugar de la app de los clubes.

### Disponibilidad

[backend/app/slots.py](backend/app/slots.py) calcula los turnos de cada día a
partir de la hora de apertura, la de cierre y la duración del turno **de cada
cancha** (`horas_de_cancha`). Precio y seña también son de la cancha: al
crear una reserva se copian a la reserva, así que cambiarlos no afecta a las
que ya existen. Las columnas de precio y horario de `configuracion_club`
quedaron sin uso desde la migración `e5a7c9b1d3f2` (se copiaron a cada
cancha); se pueden borrar más adelante.

Cambiar el horario o la duración de una cancha se rechaza (409) si deja
afuera reservas activas o turnos fijos que ya no encajan en la grilla nueva.
Desactivar una cancha se rechaza si tiene reservas activas desde hoy o si es
la última activa del club.
Un turno está libre si no tiene una reserva activa (`PENDIENTE` o
`CONFIRMADA`), ni un turno fijo para ese día de la semana, ni un bloqueo
puntual. Las canchas se ordenan por deporte y después por nombre de forma
"natural" (Cancha 2 antes que Cancha 10).

### Estados de una reserva

```text
PENDIENTE ──(admin confirma seña)──> CONFIRMADA
    │
    ├──(pasan 30 min)──> EXPIRADA      (scheduler.py lo revisa cada minuto)
    └──(admin cancela)──> CANCELADA
```

### Sesión del admin

El login devuelve un JWT y guarda la fecha en `ultimo_login_en` (se ve en el
panel interno). El frontend lo guarda en `localStorage` si se tildó
"Recordarme" o en `sessionStorage` si no
([frontend/src/api/client.js](frontend/src/api/client.js)). `apiFetch` lo
agrega como `Authorization: Bearer <token>` en cada llamada.

## Estructura del proyecto

```text
.
├── backend/
│   ├── app/
│   │   ├── routers/              # endpoints (un archivo por recurso)
│   │   │   ├── plataforma.py     #   panel interno: clubes y suscripciones
│   │   │   ├── auth.py           #   login, /me, recuperación de contraseña
│   │   │   ├── canchas.py        #   canchas (público)
│   │   │   ├── canchas_admin.py  #   grilla, turnos fijos, bloqueos (admin)
│   │   │   ├── config.py         #   configuración del club
│   │   │   ├── disponibilidad.py #   turnos libres (público)
│   │   │   └── reservas.py       #   crear, listar, confirmar, cancelar
│   │   ├── commands/             # gestión de clubes y usuarios del panel por consola
│   │   ├── main.py               # app FastAPI, registro de routers y scheduler
│   │   ├── models.py             # modelos SQLAlchemy
│   │   ├── schemas.py            # validación Pydantic (entrada y salida)
│   │   ├── tenant.py             # resolución del club por subdominio
│   │   ├── plataforma_auth.py    # host y sesión del panel interno
│   │   ├── club_service.py       # alta de clubes y validaciones compartidas
│   │   ├── deps.py               # dependencias de FastAPI
│   │   ├── security.py           # JWT, bcrypt y tokens de recuperación
│   │   ├── email_utils.py        # envío de emails
│   │   ├── slots.py              # disponibilidad y grilla de turnos
│   │   ├── scheduler.py          # vencimiento automático de reservas
│   │   ├── seed.py               # club demo para desarrollo
│   │   └── config.py             # configuración desde variables de entorno
│   ├── alembic/versions/         # migraciones
│   ├── requirements.txt
│   ├── Dockerfile
│   └── entrypoint.sh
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
│   │   │   └── ui/               #   genéricos: botón, selector de fecha, login, 404
│   │   └── utils/
│   │       ├── tiempo.js         #   fechas relativas, hoy, reloj (useAhora)
│   │       └── whatsapp.js       #   links wa.me con mensaje prellenado
│   ├── package.json
│   ├── Dockerfile
│   └── nginx.conf
├── docker-compose.yml            # PostgreSQL, API y frontend
├── .env.example                  # variables para Docker
├── .github/workflows/ci.yml      # lint y build del frontend, compilación del backend
├── PLAN.md                       # alcance y decisiones de producto
├── SECURITY.md                   # recomendaciones de seguridad
└── LICENSE
```

**Convención del frontend:** las páginas (`pages/`) coordinan estado, llamadas
a la API y eventos; los componentes (`components/`) solo reciben datos y
callbacks por props. Cada página tiene su `.css` al lado.

## Requisitos

Para desarrollo local: Python 3.11+, Node.js 22+ y npm. Para levantar todo con
una sola orden: Docker Desktop con Compose.

## Ejecución con Docker

```powershell
Copy-Item .env.example .env
# Editar .env: definir una contraseña de PostgreSQL, JWT_SECRET y ADMIN_PASSWORD
docker compose up --build
```

- Frontend: <http://localhost:8080>
- API: <http://localhost:8000>
- Swagger: <http://localhost:8000/docs>
- PostgreSQL: `localhost:5433`

El backend aplica las migraciones al iniciar. Los clubes no se crean solos: hay
que crearlos desde el [panel interno](#panel-interno-de-la-plataforma). Los datos
quedan en el volumen `pgdata`.

```powershell
docker compose down        # detiene servicios, conserva datos
docker compose down -v     # detiene servicios y borra la base local
```

## Desarrollo local

### 1. Base de datos

Se usa el PostgreSQL de Docker (SQLite no está soportado). Desde la raíz, con
el `.env` de la raíz creado:

```powershell
docker compose up -d db
```

### 2. Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
# Editar .env: DATABASE_URL con el usuario y la contraseña del .env de la raíz
alembic upgrade head
uvicorn app.main:app --reload
```

La API queda en <http://localhost:8000>. `backend/.env` es local y no se sube
al repositorio.

### 3. Club de prueba (seed)

Solo para desarrollo. Definí `SEED_DEMO=true` en `backend/.env` y ejecutá:

```powershell
python -m app.seed
```

Crea el club demo `el-tunel` con suscripción Free, un administrador, la
configuración y tres canchas. Se puede ejecutar varias veces sin duplicar
datos. No usarlo para clubes reales.

### 4. Frontend

En otra terminal:

```powershell
cd frontend
npm ci
npm run dev
```

El proxy de Vite redirige `/api` al backend local.

### 5. Usuario del panel interno

El primer usuario del panel se crea por consola. La contraseña se pide sin
mostrarla y debe tener al menos 12 caracteres:

```powershell
python -m app.commands.create_platform_user --email vos@tudominio.com --name "Tu nombre"
```

Después se entra en <http://panel.localhost:5173>.

### 6. Abrir un club en el navegador

En local el dominio base es `localhost` (`TENANT_BASE_DOMAIN=localhost`). Los
navegadores resuelven cualquier `*.localhost` a `127.0.0.1`, así que no hace
falta tocar el archivo `hosts`:

```text
http://el-tunel.localhost:5173/reservar
http://el-tunel.localhost:5173/admin/login
```

Si el club no existe, está suspendido o su prueba venció, la app muestra "Este
club no está disponible actualmente". Para probar la API sin navegador:

```powershell
curl.exe -i -H "Host: el-tunel.localhost" http://localhost:8000/api/canchas
```

## Panel interno de la plataforma

Es la forma normal de gestionar clubes. Se entra en `panel.<dominio>` (en local,
<http://panel.localhost:5173>) con un usuario creado con
`create_platform_user`.

| Pantalla | Qué hace |
|---|---|
| Clubes | Resumen (total, en prueba, activos, vencidos o suspendidos, sin uso hace 7+ días) y tabla con filtros y búsqueda. |
| Nuevo club | Crea el club, su suscripción, la configuración inicial, las canchas y el admin. Genera una contraseña temporal que se muestra una sola vez, con un botón para copiar el mensaje para el dueño. |
| Ficha del club | Suscripción con sus acciones, uso de los últimos 30 días, datos del admin, configuración cargada por el club, notas internas e historial. |

Reglas de las acciones:

- **Activar Básico:** pasa a plan Básico activo, sin vencimiento.
- **Extender prueba:** suma de 1 a 90 días a un club Free. Si la prueba ya
  venció, cuenta desde hoy. No reactiva un club suspendido.
- **Suspender:** la página de reservas y el panel del club muestran "no
  disponible" hasta reactivarlo.
- **Reactivar:** un Básico vuelve a activo; un Free vuelve a prueba solo si no
  venció (si venció, primero hay que extender la prueba o activar Básico).

## Comandos de gestión de clubes

Los mismos cambios se pueden hacer por consola, por ejemplo en un servidor sin
acceso al panel. Lo que se hace por consola no queda en el historial del panel.
Se ejecutan desde `backend` con el entorno virtual activado. Cada comando es una transacción: si falla, no deja nada a
medias.

### Crear un club

```powershell
python -m app.commands.create_club `
  --name "Club Las Palmas" `
  --subdomain las-palmas `
  --username admin `
  --email admin@clublaspalmas.com `
  --plan FREE
```

Si no se pasa `--password`, el comando la pide sin mostrarla. No conviene
pasarla como argumento porque queda en el historial de la terminal. `FREE`
crea una prueba de 14 días; `BASICO` lo activa directamente.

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

Precio, seña, horario y duración se cargan en todas las canchas como
"Pádel"; después el club puede cambiar cada una y agregar otras desde
Configuración.

El subdominio solo admite minúsculas, números y guiones. El club queda en
`{subdominio}.reservas-ya.com.ar`.

### Activar, suspender y reactivar

```powershell
python -m app.commands.activate_basic --subdomain las-palmas
python -m app.commands.suspend_club --subdomain las-palmas
python -m app.commands.reactivate_club --subdomain las-palmas
```

Un Básico suspendido vuelve a `ACTIVO`. Un Free suspendido vuelve a `TRIAL`
solo si su prueba no venció; si venció, primero hay que activar el Básico.

En Docker, los mismos comandos se ejecutan con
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
contenido) y redirigen al login si no hay sesión.

En el subdominio `panel` las rutas son otras
([PlataformaApp.jsx](frontend/src/pages/plataforma/PlataformaApp.jsx)):

| Ruta | Página |
|---|---|
| `/login` | `pages/plataforma/PlataformaLoginPage.jsx` |
| `/` | `pages/plataforma/ClubesPage.jsx` |
| `/clubes/nuevo` | `pages/plataforma/NuevoClubPage.jsx` |
| `/clubes/:id` | `pages/plataforma/ClubDetallePage.jsx` |

## API

Todo cuelga de `/api`. La documentación interactiva está en `/docs` con el
backend levantado.

| Método | Ruta | Acceso | Para qué |
|---|---|---|---|
| GET | `/api/config` | público | datos del club (el admin también puede hacer `PATCH`) |
| GET | `/api/canchas` | público | canchas activas |
| GET | `/api/disponibilidad` | público | turnos libres de un día |
| POST | `/api/reservas` | público | crear una reserva pendiente |
| POST | `/api/auth/login` | público | obtener el JWT |
| POST | `/api/auth/forgot-password` | público | enviar el email de recuperación |
| POST | `/api/auth/password/reset` | público | definir la contraseña nueva con el token |
| GET | `/api/auth/me` | admin | datos del admin logueado |
| GET | `/api/reservas?filtro=&busqueda=` | admin | listar (`hoy`, `proximas` o `todas`) |
| GET | `/api/reservas/pendientes/count` | admin | cantidad de pendientes |
| PATCH | `/api/reservas/{id}/confirmar` | admin | confirmar la seña |
| PATCH | `/api/reservas/{id}/cancelar` | admin | cancelar |
| GET | `/api/canchas/grilla?fecha=` | admin | grilla de todas las canchas |
| GET | `/api/canchas/todas` | admin | canchas, también las desactivadas |
| POST | `/api/canchas` | admin | crear una cancha con su configuración |
| PATCH | `/api/canchas/{id}` | admin | editar o desactivar (`activo`) una cancha |
| GET/POST/PATCH/DELETE | `/api/turnos-fijos` | admin | turnos fijos recurrentes |
| GET/POST/DELETE | `/api/bloqueos-puntuales` | admin | bloqueos de un turno puntual |

El cambio de contraseña desde el panel usa el mismo enlace por email que la
recuperación: no hay un endpoint para cambiarla con la sesión iniciada.

Endpoints del panel interno (solo en el subdominio `panel`, con token de
plataforma):

| Método | Ruta | Para qué |
|---|---|---|
| POST | `/api/plataforma/auth/login` | obtener el JWT (`email`, `password`) |
| GET | `/api/plataforma/auth/me` | usuario logueado |
| GET | `/api/plataforma/clubes` | listado con estado y uso |
| POST | `/api/plataforma/clubes` | crear club (devuelve la contraseña temporal) |
| GET | `/api/plataforma/clubes/{id}` | ficha completa con historial |
| POST | `/api/plataforma/clubes/{id}/activar-basico` | activar plan Básico |
| POST | `/api/plataforma/clubes/{id}/extender-prueba` | sumar días (`dias`) |
| POST | `/api/plataforma/clubes/{id}/suspender` | suspender |
| POST | `/api/plataforma/clubes/{id}/reactivar` | reactivar |
| PATCH | `/api/plataforma/clubes/{id}/notas` | guardar notas internas |

## Diseño y estilos

- Los colores son **tokens** en `:root` de
  [frontend/src/index.css](frontend/src/index.css) (`--bg`, `--panel`,
  `--border`, `--text`, `--accent`, `--success`, `--danger`, etc.). No uses
  colores sueltos en los `.css` de las páginas: usá siempre `var(--token)`.
- Estética tecnológica y minimalista, con los colores del sistema e íconos de
  `lucide-react`.
- El panel de administración se usa en una PC del club, así que está
  optimizado para escritorio. La página `/reservar` es mobile-first.
- Los componentes reutilizables (botón, selector de fecha, etc.) están en
  `components/ui/`. Antes de crear uno nuevo, fijate si ya existe ahí.

## Guías para agregar cosas

### Un endpoint nuevo

1. Definí los esquemas de entrada y salida en `schemas.py`.
2. Agregá la función en el router que corresponda, o creá uno en `routers/` y
   registralo en `main.py` con `prefix="/api"`.
3. Pedí el tenant como dependencia (`AdminTenant` para el panel,
   `PublicTenant` para lo público) y **filtrá siempre por
   `tenant.club.id`**.
4. Probalo en `/docs` o con `curl.exe` usando el header `Host` del club.

### Un campo o una tabla nueva en la base

1. Modificá `models.py`. Si es un dato de un club, que tenga `club_id`.
2. Generá y aplicá la migración:

   ```powershell
   cd backend
   alembic revision --autogenerate -m "descripcion del cambio"
   alembic upgrade head
   ```

3. Revisá el archivo generado en `alembic/versions/` antes de commitear:
   autogenerate no detecta todo (por ejemplo, cambios en un `CheckConstraint`).

No se usa `create_all`: todos los entornos se sincronizan con
`alembic upgrade head`.

### Una pantalla nueva en el panel

1. Creá `pages/admin/MiPagina.jsx` y `MiPagina.css`.
2. Si tiene piezas visuales, ponelas en `components/MiPagina/`.
3. Registrá la ruta dentro de `<Route path="/admin">` en `App.jsx`.
4. Agregá el link en `components/AdminLayout/AdminSidebar.jsx`.
5. Llamá a la API con `apiFetch('/ruta')`: el token se agrega solo.

## Ramas y flujo de trabajo

- `main`: lo que está (o va a estar) en producción. No se trabaja directo acá.
- `dev`: integración. Acá se junta todo lo terminado antes de pasarlo a `main`.
- Ramas de trabajo: salen de `dev` con un nombre descriptivo
  (`feat/panel-interno`, `fix/grilla-domingos`) y vuelven a `dev` por pull
  request.
- Cuando `dev` está probado, se abre un pull request de `dev` a `main`.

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

## Configuración y seguridad

Los valores sensibles van en variables de entorno. Nunca subas `.env`,
contraseñas, tokens ni datos de clientes. `.env.example` es solo una
plantilla.

Antes de un despliegue real, cambiá especialmente:

- `JWT_SECRET` por un secreto aleatorio largo;
- `ADMIN_PASSWORD` por una contraseña fuerte y única;
- `POSTGRES_PASSWORD` por una contraseña exclusiva del entorno.

Más información en [SECURITY.md](SECURITY.md).

## Estado del proyecto

Implementado: el alcance de la v1 de [PLAN.md](PLAN.md), multi-club con
suscripciones, el panel interno de la plataforma y el rediseño completo del panel y de la página de reservas.

Próximos pasos previstos:

- Personalización por club (logo y color de acento en la página de reservas).
- Rebranding de la landing con el diseño nuevo y un club demo.
- Seña online con Mercado Pago, opcional por club.
- Tests del backend, backups y monitoreo antes de producción.

## Licencia

Código publicado bajo una licencia personalizada de derechos reservados.
Permite únicamente la consulta, evaluación y demostración del proyecto. No se
permite su uso comercial, redistribución, modificación ni creación de trabajos
derivados sin autorización previa y expresa. Ver [LICENSE](LICENSE).
