# Deploy: Vercel + Render + Supabase

Mis notas para poner Reservas ya en producción y mantenerla. Repartí la app
en servicios con plan gratis donde se puede, para que el único costo fijo sea
el backend (Render Starter, unos USD 7 por mes):

```text
*.reservas-ya.com.ar (clubes y panel.)
        │
  Vercel     frontend: el build de React              frontend/vercel.json
        │    /api/* → rewrite al backend (manda el host del club en headers)
  Render     FastAPI + APScheduler, 1 instancia        render.yaml
        │
  Supabase   PostgreSQL (plan free)
        ▲
  GitHub     Actions: pg_dump diario → Cloudflare R2   .github/workflows/backup.yml
  Actions

  Cloudflare R2: logos de los clubes y backups (plan free)
  Resend: mails de recuperación de contraseña
```

La landing sigue en su propio proyecto de Vercel (`reservas-ya.com.ar` y
`www`).

La alternativa con todo en Railway sigue funcionando y está en
[DEPLOY-RAILWAY.md](DEPLOY-RAILWAY.md): las imágenes de Docker son las mismas.

## Cómo llega un pedido al backend

El navegador del club pide `https://club.reservas-ya.com.ar/api/...` y Vercel
lo reenvía a Render con un *rewrite*. Para el navegador es el mismo dominio,
así que no hay CORS. El problema es que el backend elige el club por el
subdominio y, al pasar por el proxy, el `Host` que le llega es el de Render.
Por eso:

- El frontend manda en cada pedido `X-Club-Host` con el host de la página
  ([client.js](../frontend/src/api/client.js)).
- Vercel además agrega `X-Forwarded-Host` con el host original.
- Con `TRUST_FORWARDED_HOST=true` el backend usa esos headers, en ese orden
  ([tenant.py](../backend/app/tenant.py)). Sin esa variable los ignora (es lo
  que pasa en desarrollo y en Docker).

Que alguien mande esos headers a mano no abre nada: es lo mismo que entrar por
el subdominio de ese club, y cada token se valida contra su club.

## Qué ya resuelve el código

- La `DATABASE_URL` (`postgres://` o `postgresql://`) se convierte sola al
  driver `postgresql+psycopg://` ([config.py](../backend/app/config.py)).
- Con `ENVIRONMENT=production` el backend no arranca si `JWT_SECRET` es el de
  ejemplo o tiene menos de 32 caracteres, y no expone `/docs`.
- Las migraciones corren solas al arrancar el backend
  ([entrypoint.sh](../backend/entrypoint.sh)).
- Un solo proceso y una sola instancia, a propósito: el scheduler que vence
  las reservas corre dentro del backend y con más instancias se duplicaría.
- El pool de conexiones es chico (5 + 5, configurable con `DB_POOL_SIZE` y
  `DB_MAX_OVERFLOW`) porque el pooler de Supabase free admite pocas.
- Healthcheck: `/api/health` (también verifica la base).
- Los logos van a R2, porque el disco de Render se borra en cada deploy.

## 1. Base de datos en Supabase

1. **New project** en [Supabase](https://supabase.com), región **East US
   (North Virginia)**, la misma que el backend. Guardo la contraseña de la
   base en un lugar seguro.
2. **Connect → Connection string → Session pooler**. Me quedo con esa URL:

   ```text
   postgresql://postgres.<ref>:<password>@aws-0-us-east-1.pooler.supabase.com:5432/postgres?sslmode=require
   ```

   Va el **Session pooler** (puerto 5432):
   - La conexión directa de Supabase free es solo IPv6 y Render no sale por
     IPv6.
   - El *Transaction pooler* (6543) no lo uso porque se lleva mal con las
     migraciones.

Las tablas las crean las migraciones cuando arranca el backend: en Supabase no
hay que hacer nada más. Supabase free pausa un proyecto después de una semana
sin actividad, pero el scheduler del backend consulta la base cada minuto, así
que no se pausa mientras el backend esté prendido.

## 2. Backend en Render

1. En [Render](https://render.com): **New → Blueprint** y elijo el repo
   `reserva-ya`. Render lee [render.yaml](../render.yaml) y arma el servicio
   `reservasya-backend`: plan Starter, región Virginia, Docker, healthcheck en
   `/api/health` y deploy automático cuando cambia `backend/` en `main`.
2. Me pide las variables marcadas como `sync: false`:

   | Variable | Valor |
   |---|---|
   | `DATABASE_URL` | la del Session pooler de Supabase |
   | `RESEND_API_KEY` | ver [paso 6](#6-emails-de-recuperación-de-contraseña) |
   | `S3_ENDPOINT_URL` | `https://<account_id>.r2.cloudflarestorage.com` |
   | `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` | token de R2 del [paso 5](#5-logos-de-los-clubes-en-cloudflare-r2) |

   `JWT_SECRET` lo genera Render solo, y el resto ya viene en el blueprint.
3. Cuando termina el primer deploy, `https://reservasya-backend.onrender.com/api/health`
   tiene que responder `{"status": "ok"}`.

Si Render le pone otro nombre al servicio (porque `reservasya-backend` ya
existe), cambio la URL del rewrite en
[frontend/vercel.json](../frontend/vercel.json).

## 3. Frontend en Vercel

1. **Add New → Project**, importo el mismo repo y en **Root Directory** pongo
   `frontend`. El resto lo toma de [vercel.json](../frontend/vercel.json):
   - el build de Vite;
   - el rewrite de `/api` a Render;
   - que cualquier otra ruta caiga en `index.html`;
   - la caché larga de `/assets`;
   - los headers de seguridad.
2. No necesita variables de entorno.
3. **Settings → Domains → Add**: `*.reservas-ya.com.ar`. Con eso entran todos
   los clubes y también `panel.reservas-ya.com.ar`.
   - El comodín en Vercel funciona porque los nameservers del dominio son los
     de Vercel.
   - La landing (otro proyecto) conserva `reservas-ya.com.ar` y `www`: un
     dominio exacto tiene prioridad sobre el comodín.

Vercel Hobby es para uso no comercial. Si crece o me lo piden, paso al plan
Pro o muevo el frontend a otro lado: es un build estático.

## 4. Mi usuario del panel

Desde mi PC, con el venv del backend y la URL de Supabase:

```powershell
cd backend
$env:DATABASE_URL = "<url del Session pooler>"
python -m app.commands.create_platform_user --email <mi-email> --name "<mi nombre>"
Remove-Item Env:DATABASE_URL
```

También se puede desde la **Shell** del servicio en Render. Después entro a
`https://panel.reservas-ya.com.ar` y doy de alta los clubes desde ahí.

## 5. Logos de los clubes en Cloudflare R2

1. En Cloudflare → **R2**: un bucket privado `reservasya-media`. No hace falta
   dominio público: los logos los sirve el backend en `/api/media/...`.
2. **R2 → Manage API tokens → Create**: permiso *Object Read & Write* solo
   sobre ese bucket. El Access Key ID y el Secret van a `S3_ACCESS_KEY_ID` y
   `S3_SECRET_ACCESS_KEY` en Render.

Para probarlo, subo un logo desde Configuración de un club y me fijo que
aparezca en la página de reservas. El backup de la base no incluye estos
archivos: si se pierde un logo, el club lo vuelve a subir.

## 6. Emails de recuperación de contraseña

Los mails salen de `no-reply@reservas-ya.com.ar` por
[Resend](https://resend.com). Agrego el dominio en Resend, cargo en el DNS de
Vercel los registros que pide (SPF y DKIM) y pongo la API key en
`RESEND_API_KEY` en Render.

## 7. Backups a Cloudflare R2

Supabase free no tiene backups, así que los hace un workflow de GitHub
Actions ([backup.yml](../.github/workflows/backup.yml)) todos los días a las
07:00 UTC (04:00 en Argentina): `pg_dump` del esquema `public` y subida a R2.

1. En R2: un bucket privado `reservasya-backups`, con una regla en
   **Settings → Object lifecycle rules** que borre los objetos de más de 30
   días.
2. Un token de R2 con *Object Read & Write* solo sobre ese bucket.
3. En GitHub: **Settings → Secrets and variables → Actions → New repository
   secret**:

   | Secret | Valor |
   |---|---|
   | `BACKUP_DATABASE_URL` | la URL del Session pooler de Supabase |
   | `R2_ENDPOINT` | `https://<account_id>.r2.cloudflarestorage.com` |
   | `R2_BUCKET` | `reservasya-backups` |
   | `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` | el token de R2 |

4. **Actions → Backup de la base → Run workflow** para probarlo y fijarme que
   el log diga `Subido a s3://...`.

Si el repo es público, GitHub pausa los workflows programados después de 60
días sin commits: si el repo está quieto mucho tiempo, reviso que siga
corriendo. El workflow usa `pg_dump` 17; si Supabase pasa la base a una
versión mayor, cambio `PG_MAJOR` en el workflow.

### Restaurar un backup

Descargo el `.dump` de R2 y lo restauro contra la URL de Supabase:

```powershell
pg_restore --clean --if-exists --no-owner --dbname "<url del Session pooler>" reservasya_AAAA-MM-DD_HHMM.dump
```

## 8. Monitoreo

Ninguno de estos servicios me avisa si la app se cae. Uso
[UptimeRobot](https://uptimerobot.com) (gratis) apuntando a
`https://panel.reservas-ya.com.ar/api/health`. Así el chequeo pasa por Vercel,
Render y Supabase de una vez.

## Deploys siguientes

- Cada push a `main` despliega el frontend en Vercel y, si cambió `backend/`,
  también el backend en Render.
- Las migraciones corren cuando arranca el backend nuevo, mientras el anterior
  todavía atiende. Por eso las hago compatibles hacia atrás: primero agrego
  columnas, y renombro o borro recién en un deploy posterior.
- Vercel también arma un *preview* por cada rama. Esos previews usan el mismo
  backend de producción, pero no abren ningún club porque no están en
  `*.reservas-ya.com.ar`.
