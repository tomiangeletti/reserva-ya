# Deploy en Railway (alternativa)

> El deploy que uso es el de [DEPLOY.md](DEPLOY.md) (Vercel + Render +
> Supabase), porque sale más barato. Esta guía queda por si quiero tener todo
> en un solo lugar: las imágenes de Docker siguen funcionando igual.

Mis notas para poner Reservas ya en producción y mantenerla. La landing
sigue en Vercel (`reservas-ya.com.ar` y `www`) y la app corre en Railway,
en un proyecto con cuatro servicios:

```text
*.reservas-ya.com.ar (incluye panel.)
        │
  web       nginx: sirve el React y pasa /api al backend      frontend/
        │   (red privada de Railway, conserva el Host)
  backend   FastAPI + APScheduler, 1 réplica                  backend/
        │
  Postgres  base administrada por Railway
        ▲
  backup    cron diario: pg_dump → Cloudflare R2              ops/backup/
```

## Qué ya resuelve el código

Lo dejé preparado para no tener que acordarme de estas cosas en cada deploy:

- La `DATABASE_URL` de Railway (`postgresql://...`) se convierte sola al
  driver `postgresql+psycopg://` ([config.py](../backend/app/config.py)).
- Con `ENVIRONMENT=production` el backend no arranca si `JWT_SECRET` es el de
  ejemplo o tiene menos de 32 caracteres, y no expone `/docs`.
- Las migraciones corren solas cuando arranca el backend
  ([entrypoint.sh](../backend/entrypoint.sh)).
- El backend escucha en IPv4 e IPv6 ([serve.py](../backend/app/serve.py)),
  porque la red privada de Railway puede ser solo IPv6 y `uvicorn --host ::`
  deja afuera a IPv4.
- Un solo proceso y una sola réplica, a propósito: el scheduler que vence las
  reservas corre dentro del backend y con más réplicas se duplicaría.
- Healthchecks: `/api/health` en el backend (también verifica la base) y
  `/healthz` en el servicio web.
- Los logos se guardan en R2 (el disco de Railway se borra en cada deploy). Si
  en producción falta esa configuración, la app arranca igual pero subir un
  logo responde 503.

## 1. Proyecto y base de datos

1. En Railway: **New Project → Deploy from GitHub repo** y elijo
   `reserva-ya`. Ese primer servicio pasa a ser el `backend`.
2. En el proyecto: **Create → Database → PostgreSQL**. Queda un servicio
   llamado `Postgres`.

## 2. Servicio `backend`

En **Settings** del servicio:

- Nombre: `backend` (lo uso en las referencias de más abajo).
- **Source → Root Directory**: `/backend`.
- **Source → Branch**: `main`. Cada push a `main` despliega.
- **Config-as-code → Railway config file**: `/backend/railway.json`. La ruta
  va desde la raíz del repo, no desde el Root Directory.
- **Networking**: sin dominio público; solo lo usa el servicio web.

En **Variables → Raw Editor** pego
[backend/.env.production.example](../backend/.env.production.example) y
completo `JWT_SECRET` con un valor nuevo:

```powershell
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

`DATABASE_URL=${{Postgres.DATABASE_URL}}` es una referencia: Railway la
completa con la URL interna de la base.

## 3. Servicio `web`

**Create → GitHub Repo** con el mismo repo y, en **Settings**:

- Nombre: `web`.
- **Root Directory**: `/frontend`. **Branch**: `main`.
- **Railway config file**: `/frontend/railway.json`.

Variable:

```text
BACKEND_URL=http://${{backend.RAILWAY_PRIVATE_DOMAIN}}:8000
```

Antes de tocar el DNS puedo generar un dominio `*.up.railway.app` en
**Networking → Generate Domain** y comprobar que `/healthz` responde `ok`. Los
clubes no abren en ese dominio, porque se resuelven por subdominio de
`reservas-ya.com.ar`.

## 4. Dominio y DNS (en Vercel)

1. En el servicio `web`: **Networking → Custom Domain** →
   `*.reservas-ya.com.ar`. Con eso entran todos los clubes y también
   `panel.reservas-ya.com.ar`.
2. Railway muestra los registros que hay que crear: normalmente un `CNAME`
   para `*` y otro para `_acme-challenge` (el certificado HTTPS del comodín).
3. En Vercel: **Domains → reservas-ya.com.ar → DNS Records → Add**, cargo
   exactamente esos registros.
4. Los registros de la raíz y de `www` no se tocan: son de la landing. Los
   registros explícitos tienen prioridad sobre el comodín, así que la landing
   sigue andando. Si algún proyecto de Vercel tiene `*.reservas-ya.com.ar`
   como dominio, hay que sacárselo.

Cuando Railway da el dominio por verificado (puede tardar unos minutos),
`https://panel.reservas-ya.com.ar` abre el login del panel interno.

## 5. Mi usuario del panel

Con la [CLI de Railway](https://docs.railway.com/guides/cli) instalada y el
proyecto vinculado (`railway link`):

```powershell
railway ssh --service backend
```

y dentro del contenedor:

```sh
python -m app.commands.create_platform_user --email <mi-email> --name "<mi nombre>"
```

A partir de ahí los clubes los doy de alta desde el panel.

## 6. Emails de recuperación de contraseña

Los mails salen de `no-reply@reservas-ya.com.ar` a través de
[Resend](https://resend.com). En Resend agrego el dominio
`reservas-ya.com.ar`, cargo en el DNS de Vercel los registros que pide (SPF y
DKIM) y pongo la API key en `RESEND_API_KEY` del backend. En producción, sin
esa variable, pedir el mail de recuperación da error.

## 7. Logos de los clubes en Cloudflare R2

1. En Cloudflare → **R2**: un bucket privado para los archivos, aparte del de
   backups (por ejemplo `reservasya-media`). No hace falta dominio público:
   los logos los sirve el backend en `/api/media/...`.
2. **R2 → Manage API tokens → Create**: permiso *Object Read & Write* solo
   sobre ese bucket.
3. En las variables del `backend`:

   ```text
   STORAGE_BACKEND=s3
   S3_ENDPOINT_URL=https://<account_id>.r2.cloudflarestorage.com
   S3_BUCKET=reservasya-media
   S3_ACCESS_KEY_ID=<access key del token>
   S3_SECRET_ACCESS_KEY=<secret del token>
   ```

Para probarlo, subo un logo desde Configuración de un club y me fijo que
aparezca en la página de reservas. Ojo: el backup de la base no incluye estos
archivos; si se pierde un logo, el club lo vuelve a subir.

## 8. Backups a Cloudflare R2

1. En Cloudflare → **R2**: un bucket privado (por ejemplo
   `reservasya-backups`). En **Settings → Object lifecycle rules**, una regla
   que borre los objetos de más de 30 días.
2. **R2 → Manage API tokens → Create**: permiso *Object Read & Write* solo
   sobre ese bucket. Me guardo el Access Key ID, el Secret y el endpoint
   (`https://<account_id>.r2.cloudflarestorage.com`).
3. En Railway: **Create → GitHub Repo**, mismo repo. Nombre `backup`,
   **Root Directory** `/ops/backup`, **Railway config file**
   `/ops/backup/railway.json`. Corre todos los días a las 07:00 UTC (04:00 en
   Argentina) y termina.
4. Variables del servicio:

   ```text
   DATABASE_URL=${{Postgres.DATABASE_URL}}
   R2_ENDPOINT=https://<account_id>.r2.cloudflarestorage.com
   R2_BUCKET=reservasya-backups
   AWS_ACCESS_KEY_ID=<access key del token>
   AWS_SECRET_ACCESS_KEY=<secret del token>
   ```

Después del primer deploy reviso en los logs del servicio que diga
`Subido a s3://...`.

### Restaurar un backup

Descargo el `.dump` de R2 y lo restauro contra la URL pública de la base
(`DATABASE_PUBLIC_URL` en las variables de `Postgres`):

```powershell
pg_restore --clean --if-exists --no-owner --dbname "<DATABASE_PUBLIC_URL>" reservasya_AAAA-MM-DD_HHMM.dump
```

Si el servidor es Postgres 16 puede aparecer un aviso por
`transaction_timeout`; es inofensivo. La imagen de backup usa `pg_dump` 17: si
Railway pasa la base a una versión mayor, hay que cambiar `PG_MAJOR` en
[ops/backup/Dockerfile](../ops/backup/Dockerfile).

## Deploys siguientes

Cada push a `main` vuelve a desplegar `backend` y `web`. Las migraciones corren
cuando arranca el backend nuevo, mientras el anterior todavía atiende, así que
las hago compatibles hacia atrás: primero agregar columnas, y renombrar o
borrar recién en un deploy posterior.

## Probar las imágenes en local

`docker compose up --build` usa las mismas imágenes que producción. Para
probar el backup sin subir nada:

```powershell
docker build -t reservasya-backup ops/backup
docker run --rm --network eltunel_default -e BACKUP_DRY_RUN=1 -e DATABASE_URL="postgresql://eltunel:<password>@db:5432/eltunel" reservasya-backup
```
