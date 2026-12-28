# Auditoría de Corporaciones CB

**Fecha:** 26 de diciembre de 2026  
**Alcance:** inspección estática del proyecto. No se modificó el código de la aplicación ni se conectó a MongoDB durante la revisión.

## 1. Estructura real

Inventario de archivos y carpetas del proyecto, excluyendo `node_modules` y `.git`.

### Carpetas

- [admin/](../admin/) — páginas administrativas.
- [assets/](../assets/) — recursos estáticos.
  - [assets/css/](../assets/css/) — hojas de estilo.
  - [assets/images/](../assets/images/) — existe, pero está vacía.
  - [assets/js/](../assets/js/) — scripts del navegador.
- [backend/](../backend/) — servidor Express.
  - [backend/middleware/](../backend/middleware/) — middleware de acceso local.
  - [backend/models/](../backend/models/) — esquemas Mongoose.
  - [backend/routes/](../backend/routes/) — routers de la API.
- [comida/](../comida/) — módulo de comida.
- [cuenta/](../cuenta/) — módulo de cuenta.
- [docs/](./) — documentación del proyecto.
- [joyeria/](../joyeria/) — módulo de joyería.
- [renta/](../renta/) — módulo de renta.
- [streaming/](../streaming/) — páginas de streaming.

### Archivos

- [`.env`](../.env) — configuración local. Contiene variables configuradas; sus valores no se reproducen aquí.
- [`.env.example`](../.env.example) — plantilla que solo contiene `STREAM_KEY=`.
- [`.gitignore`](../.gitignore) — ignora `node_modules` y `.env`.
- [ARQUITECTURA.md](../ARQUITECTURA.md) — arquitectura y plan anteriores; no refleja todo el estado actual.
- [index.html](../index.html) — HUB principal.
- [package.json](../package.json) — dependencias y scripts npm.
- [package-lock.json](../package-lock.json) — versiones fijadas de las dependencias.
- [admin/index.html](../admin/index.html) — entrada al panel administrativo.
- [admin/cuentas.html](../admin/cuentas.html) — interfaz de cuentas y accesos.
- [assets/css/style.css](../assets/css/style.css) — estilos del HUB y cuentas.
- [assets/css/streaming.css](../assets/css/streaming.css) — estilos del streaming y su panel.
- [assets/js/cuentas.js](../assets/js/cuentas.js) — gestión de cuentas desde el navegador.
- [assets/js/panel.js](../assets/js/panel.js) — lógica del panel de streaming.
- [assets/js/streaming.js](../assets/js/streaming.js) — actualización del estado público del streaming.
- [backend/server.js](../backend/server.js) — configuración de Express, MongoDB, rutas y estáticos.
- [backend/middleware/localhostOnly.js](../backend/middleware/localhostOnly.js) — filtro de acceso loopback; no autentica usuarios.
- [backend/models/User.js](../backend/models/User.js) — esquema de usuarios.
- [backend/models/Cuenta.js](../backend/models/Cuenta.js) — esquema de cuentas de servicios.
- [backend/routes/auth.js](../backend/routes/auth.js) — registro e inicio de sesión.
- [backend/routes/cuentas.js](../backend/routes/cuentas.js) — API de cuentas.
- [backend/routes/setup.js](../backend/routes/setup.js) — formulario y guardado de configuración MongoDB.
- [backend/routes/stream.js](../backend/routes/stream.js) — estado y clave de streaming.
- [comida/index.html](../comida/index.html) — existe, pero está vacío (0 bytes).
- [cuenta/index.html](../cuenta/index.html) — existe, pero está vacío (0 bytes).
- [joyeria/index.html](../joyeria/index.html) — existe, pero está vacío (0 bytes).
- [renta/index.html](../renta/index.html) — existe, pero está vacío (0 bytes).
- [streaming/index.html](../streaming/index.html) — vista pública del streaming.
- [streaming/panel.html](../streaming/panel.html) — panel del creador.
- [OBS-MULTI-RTMP.md](./OBS-MULTI-RTMP.md) — guía de multistream en OBS.
- [GRABACION-EDICION.md](./GRABACION-EDICION.md) — guía de grabación y edición.

No se encontró `streaming/grabaciones/`, un README ni archivos de pruebas. No se detectó una carpeta `.git`; por eso no es posible confirmar el historial o seguimiento de archivos.

## 2. Backend

### Rutas montadas en `server.js`

| Método y ruta | Archivo | Comportamiento y protección |
|---|---|---|
| `GET /api/health` | [backend/server.js](../backend/server.js) | Pública; indica que la API está funcionando. |
| `POST /api/auth/register` | [backend/routes/auth.js](../backend/routes/auth.js) | Pública; crea usuarios y hashea la contraseña. |
| `POST /api/auth/login` | [backend/routes/auth.js](../backend/routes/auth.js) | Pública; compara credenciales y entrega un JWT. |
| `GET /api/stream/status` | [backend/routes/stream.js](../backend/routes/stream.js) | Sin auth; devuelve estado placeholder y la clave de entorno. |
| `POST /api/stream/key` | [backend/routes/stream.js](../backend/routes/stream.js) | Sin auth; guarda la clave solo en memoria del proceso. |
| `GET /api/cuentas` | [backend/routes/cuentas.js](../backend/routes/cuentas.js) | Restringida a loopback; devuelve metadatos, `hasKey` y máscara, no la clave completa. |
| `POST /api/cuentas` | [backend/routes/cuentas.js](../backend/routes/cuentas.js) | Restringida a loopback; crea/actualiza una cuenta en MongoDB. |
| `DELETE /api/cuentas/:servicio` | [backend/routes/cuentas.js](../backend/routes/cuentas.js) | Restringida a loopback. |
| `GET /setup` | [backend/routes/setup.js](../backend/routes/setup.js) | Pública; genera el formulario de configuración. |
| `POST /setup` | [backend/routes/setup.js](../backend/routes/setup.js) | Pública; prueba una URI y la escribe en `.env`. |
| `GET /admin/cuentas.html` | [backend/server.js](../backend/server.js) | Página estática protegida por el filtro loopback. |

Además, `express.static` entrega los archivos estáticos de la raíz; los prefijos `/backend` y `/node_modules` se bloquean con 404.

### Modelos Mongoose

- [User](../backend/models/User.js): `name`, `email` (único y en minúsculas), `password`, `phone`, `role` (`cliente` o `admin`), `addresses[]` y `createdAt`. Cada dirección tiene `label`, `street`, `city`, `state`, `zip`, `phone` y `references`.
- [Cuenta](../backend/models/Cuenta.js): `servicio` (único), `usuario`, `key` (`select:false`), `nota`, `estado` (`configured`, `pending` o `review`) y `updatedAt`.

### Auth y estáticos

No se encontró middleware que verifique JWT (`jwt.verify`) ni comprobación de `Authorization`. Registro y login generan/entregan tokens, pero **ninguna ruta exige esos tokens**. El middleware [localhostOnly.js](../backend/middleware/localhostOnly.js) limita el acceso por loopback, host y origen; no es autenticación.

Orden general en [backend/server.js](../backend/server.js):

1. `cors()` global y `express.json()`.
2. Endpoint de salud y routers de auth, streaming, cuentas y setup.
3. Ruta explícita de cuentas y bloqueos de `/backend` y `/node_modules`.
4. Comprobación adicional para aliases de la página de cuentas.
5. `express.static(path.join(__dirname, '..'))`.

El servidor usa `process.env.PORT || 3000`; el `.env` configura `PORT=3000`. Intenta conectar a MongoDB antes de escuchar y, si falla, arranca en modo configuración. El comando definido es `npm start`.

## 3. Frontend

### Páginas HTML

- [index.html](../index.html) — título “Corporaciones CB” y cuadrícula para los seis negocios.
- [streaming/index.html](../streaming/index.html) — canal, badge OFFLINE, iframe, espectadores y chat placeholder; usa [streaming.js](../assets/js/streaming.js). El iframe apunta a `https://TU-DOMINIO/embed/video`.
- [streaming/panel.html](../streaming/panel.html) — estado, espectadores, clave, destinos y grabaciones; usa [panel.js](../assets/js/panel.js).
- [admin/index.html](../admin/index.html) — panel administrativo con enlace a cuentas; sin JS propio.
- [admin/cuentas.html](../admin/cuentas.html) — búsqueda, tarjetas, formulario, importación/exportación; usa [cuentas.js](../assets/js/cuentas.js).
- [comida/index.html](../comida/index.html), [joyeria/index.html](../joyeria/index.html), [renta/index.html](../renta/index.html) y [cuenta/index.html](../cuenta/index.html) — existen, pero están vacíos.

`/setup` no tiene un archivo HTML propio: su HTML y JS están embebidos en [setup.js](../backend/routes/setup.js).

### CSS y JS

- [assets/css/style.css](../assets/css/style.css) — HUB y página de cuentas; estilos oscuros y responsive.
- [assets/css/streaming.css](../assets/css/streaming.css) — streaming público y panel; oscuro y responsive.
- [assets/js/streaming.js](../assets/js/streaming.js) — consulta `/api/stream/status` cada 15 segundos.
- [assets/js/panel.js](../assets/js/panel.js) — consulta estado, copia la clave y guarda la selección de destinos en `localStorage`.
- [assets/js/cuentas.js](../assets/js/cuentas.js) — carga y guarda cuentas mediante API; limita caché e importación/exportación a metadatos.

### Navegación

- HUB → Streaming, Comida, Joyería, Renta, Cuenta y Admin.
- Streaming público → HUB.
- Panel de streaming → HUB; no hay enlace desde el HUB al panel.
- Admin → Cuentas y accesos → Admin.
- Las páginas de Comida, Joyería, Renta y Cuenta están vacías.

## 4. Lo que funciona vs. lo que falta

### Implementado en el código

- Servidor Express, script `start`, servicio de estáticos y fallback de arranque si falla MongoDB.
- Registro/login con bcrypt y emisión de JWT, aunque los JWT no protegen rutas.
- Interfaces del HUB, streaming, panel y cuentas.
- Modelo y API MongoDB de cuentas; el GET no serializa la clave y el frontend no la guarda en `localStorage` ni la exporta.
- Guías de OBS multistream y grabación/edición.

### Incompleto o sin verificar

- La API de streaming siempre declara `online: false` y `viewers: 0`; no consulta Owncast. La clave se cambia en memoria y no se persiste.
- El panel solo consulta estado; no llama a `POST /api/stream/key`. Destinos y grabaciones no tienen integración real.
- El reproductor conserva el dominio `TU-DOMINIO`; no se puede verificar el despliegue de Owncast en Railway desde estos archivos.
- No se probó la conexión real de la API de cuentas con MongoDB.
- Cuatro módulos del HUB están vacíos y no existe la carpeta de grabaciones.
- [ARQUITECTURA.md](../ARQUITECTURA.md) describe un árbol/plan anteriores. [`.env.example`](../.env.example) no incluye `MONGO_URI`, `JWT_SECRET` ni `PORT`.
- El script `test` de [package.json](../package.json) es un placeholder que termina con error; no hay suite de pruebas configurada.

### Comentarios `// TODO`

- [backend/routes/stream.js](../backend/routes/stream.js): dos `TODO: auth`, uno para `GET /status` y otro para `POST /key`.
- [backend/routes/cuentas.js](../backend/routes/cuentas.js): `TODO: auth`; indica que no hay middleware reutilizable.
- No se encontraron `TODO` en los scripts del frontend.

## 5. Riesgos / seguridad

1. **Crítico — clave de streaming expuesta:** `GET /api/stream/status` devuelve `process.env.STREAM_KEY` sin auth. `POST /api/stream/key` también es público y permite cambiarla en memoria. El panel muestra esa clave en texto. Aunque `STREAM_KEY` está vacío actualmente, quien pueda llamar al POST puede establecerla y luego leerla.
2. **Crítico — configuración MongoDB expuesta:** `/setup` es público, recibe credenciales y escribe `MONGO_URI` en `.env`. Debe limitarse a loopback/autenticación y deshabilitarse tras la configuración.
3. **Auth incompleta:** no existe middleware que verifique JWT. La API de cuentas solo tiene filtro loopback; las rutas de streaming no tienen protección.
4. **Panel administrativo público:** `admin/index.html` y `streaming/panel.html` son estáticos públicos. La página de cuentas sí tiene filtro loopback, pero la página del panel de streaming puede consultar la API de clave pública.
5. **CORS global:** `cors()` está habilitado para toda la app. No reemplaza autorización ni autenticación.
6. **HTML de setup:** el JS embebido inserta `data.message` dentro de `innerHTML`; es más seguro usar `textContent` y no devolver errores internos sin filtrar.
7. **Secretos y Git:** no se encontraron claves reales literales en el código; sí placeholders como `TU-DOMINIO`. El `.env` contiene variables configuradas para MongoDB y JWT, pero sus valores no se incluyen aquí; `STREAM_KEY` está vacío. `.env` aparece en `.gitignore`, aunque al no existir `.git` no se puede verificar su historial o seguimiento.

## 6. Estado de las fases

| Fase | Estado | Observación |
|---|---|---|
| 0 — HUB | ✅ | Implementado; cuatro destinos todavía vacíos. |
| 1 — Streaming público + panel | ✅ | Interfaces creadas; varias funciones siguen siendo placeholders. |
| 2 — Owncast Railway | ⏳ | Despliegue no verificable desde el proyecto; dominio en el HTML es placeholder. |
| 3 — Reproductor conectado | ⏳ | Iframe y polling escritos, pero dominio inválido de ejemplo y estado backend fijo. |
| 4 — Panel conectado a API | ⏳ | Consulta estado/copia clave; no persiste clave ni configura destinos en backend. |
| 5 — OBS multi-RTMP | ✅ | Guía lista; instalación y destinos reales no verificados. |
| 6 — Grabación/edición | ✅ | Guía lista; no hay carpeta ni grabaciones que validar. |
| 7 — Cuentas/keys en backend | ✅ | Modelo, rutas y UI implementados; integración real y auth siguen pendientes de validar. |

## 7. Próximo paso recomendado

1. Retirar la clave de la respuesta pública de streaming y proteger sus rutas; limitar `/setup` a acceso local/autenticado.
2. Configurar el dominio real de Owncast e integrar su estado; probar la persistencia de cuentas contra MongoDB.
3. Completar los módulos vacíos y añadir pruebas; actualizar `.env.example` y [ARQUITECTURA.md](../ARQUITECTURA.md).
