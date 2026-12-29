# Estado actual — Corporaciones CB

## 1. Fecha y resumen

**Fecha:** 2026-12-28  
**Resumen:** El HUB, las páginas de streaming y las rutas protegidas existen; la conexión de Owncast devuelve HTTP 503 localmente y la vista de cuentas no adjunta el JWT que exige su API.

Auditoría basada en los archivos actuales, el estado de Git y comprobaciones HTTP locales. No se leyeron ni reproducen valores de `.env`; el despliegue de Railway y la base de datos externa no se verificaron directamente.

## 2. Árbol de archivos

Se excluyen `node_modules` y `.git`. Cada entrada es un archivo:

```text
.env — configuración local; no se incluyen sus valores.
.env.example — plantilla de variables de entorno.
.gitignore — exclusiones de Git.
ARQUITECTURA.md — descripción y plan de arquitectura; contiene afirmaciones que ya no coinciden con el código actual.
ESTADO-ACTUAL.md — este informe.
index.html — HUB principal y navegación a los módulos.
package.json — dependencias y comandos npm.
package-lock.json — versiones fijadas de dependencias.
admin/index.html — entrada al panel de administración.
admin/cuentas.html — vista de cuentas, cuentas obligatorias y formulario.
assets/css/style.css — estilos del HUB y las cuentas.
assets/css/streaming.css — estilos responsive del canal y panel de streaming.
assets/js/cuentas.js — interfaz y sincronización de cuentas.
assets/js/panel.js — estado, clave y selección local de destinos de streaming.
assets/js/streaming.js — polling del estado del canal público.
backend/server.js — Express, conexión MongoDB, montaje de rutas y estáticos.
backend/middleware/auth.js — validación JWT y autorización de administrador.
backend/middleware/localhostOnly.js — restricción de acceso a loopback.
backend/models/Config.js — configuración de streaming en MongoDB.
backend/models/Cuenta.js — esquema MongoDB de cuentas de servicios.
backend/models/User.js — esquema MongoDB de usuarios y direcciones.
backend/routes/auth.js — registro e inicio de sesión.
backend/routes/cuentas.js — operaciones de lectura, escritura y borrado de cuentas.
backend/routes/setup.js — configuración inicial de MongoDB y página HTML embebida.
backend/routes/stream.js — estado de Owncast y guardado de la clave de streaming.
comida/index.html — plantilla “Contenido próximamente” para Comida.
cuenta/index.html — plantilla “Contenido próximamente” para Cuenta.
docs/AUDITORIA.md — auditoría anterior; sus observaciones de rutas, streaming y TODO están desactualizadas.
docs/GRABACION-EDICION.md — guía para grabar en PS5/OBS y editar clips.
docs/OBS-MULTI-RTMP.md — guía de configuración de emisión simultánea con OBS.
joyeria/index.html — plantilla “Contenido próximamente” para Joyería.
renta/index.html — plantilla “Contenido próximamente” para Renta.
streaming/grabaciones/.gitkeep — conserva el directorio de grabaciones en Git.
streaming/index.html — página pública del canal Owncast.
streaming/panel.html — interfaz del panel de streaming.
```

## 3. Backend

### Rutas montadas desde `backend/server.js`

| Método y ruta | Archivo | Auth / restricción |
|---|---|---|
| `GET /api/health` | `backend/server.js` | Pública. |
| `POST /api/auth/register` | `backend/routes/auth.js` | Pública; crea usuarios con rol predeterminado `cliente`. |
| `POST /api/auth/login` | `backend/routes/auth.js` | Pública; entrega JWT. |
| `GET /api/stream/status` | `backend/routes/stream.js` | Pública; no requiere JWT. |
| `POST /api/stream/key` | `backend/routes/stream.js` | `requireAdmin`, que primero aplica `requireAuth` y luego exige rol `admin`. |
| `GET /api/cuentas` | `backend/routes/cuentas.js` | `localhostOnly` y `requireAuth`. |
| `POST /api/cuentas` | `backend/routes/cuentas.js` | `localhostOnly` y `requireAuth`. |
| `DELETE /api/cuentas/:servicio` | `backend/routes/cuentas.js` | `localhostOnly` y `requireAuth`. |
| `GET /setup` | `backend/routes/setup.js` | `localhostOnly`; responde 403 si el setup ya se completó o MongoDB está conectado con `MONGO_URI`. |
| `POST /setup` | `backend/routes/setup.js` | Mismas restricciones de setup; prueba la URI y actualiza `.env`. |
| `GET /admin/cuentas.html` | `backend/server.js` | `localhostOnly`. |
| Archivos estáticos restantes | `backend/server.js` | `express.static`; no requieren autenticación. `/backend` y `/node_modules` se bloquean con 404. |

Comprobación HTTP local realizada durante la auditoría: `/api/health` respondió **200**, `/api/stream/status` **503**, `/api/cuentas` **401** y `/setup` **200**. La respuesta 200 de `/setup` es desde loopback y significa que el proceso actual permite todavía la configuración inicial; no es una ruta pública para cualquier host.

### Middlewares

- `backend/middleware/auth.js` exporta `requireAuth` y `requireAdmin`. `requireAuth` valida `Authorization: Bearer <JWT>` con `JWT_SECRET`, coloca el payload en `req.user` o responde 401. `requireAdmin` compone `requireAuth` y responde 403 si `req.user.role !== 'admin'`.
- `backend/middleware/localhostOnly.js` exporta una función middleware. Comprueba dirección remota loopback, hostname local permitido y, cuando existe, origen local; si no coincide, responde 404. Limita por host, no sustituye autenticación.

### Modelos Mongoose

- `User` (`backend/models/User.js`): `name` requerido; `email` requerido, único y en minúsculas; `password` requerido; `phone` predeterminado vacío; `role` enum `cliente`/`admin`, predeterminado `cliente`; `addresses[]`; `createdAt`. Cada dirección tiene `label`, `street`, `city`, `state`, `zip`, `phone` y `references`.
- `Cuenta` (`backend/models/Cuenta.js`): `servicio` requerido, único y trim; `usuario`; `key` con `select: false`; `nota`; `estado` enum `configured`/`pending`/`review`; `updatedAt`.
- `Config` (`backend/models/Config.js`): `_id` con predeterminado `stream`; `streamKey` con `select: false`; `updatedAt`; colección `config`.

### Preguntas de seguridad solicitadas

- ¿`GET /api/stream/status` devuelve `STREAM_KEY` en claro? **No.** Devuelve `hasKey` y, cuando existe una clave, solo su sufijo en `streamKeyMasked`.
- ¿`POST /api/stream/key` tiene `requireAuth`? **Sí, indirectamente:** lleva `requireAdmin`, que invoca `requireAuth` y además requiere rol administrador.
- ¿`/setup` está protegido o se deshabilita después de configurar? **Sí.** Se limita a loopback y se bloquea después de completar setup o cuando MongoDB conecta con `MONGO_URI`. En la comprobación local aún respondió 200.
- ¿`/api/cuentas` tiene `requireAuth`? **Sí**, además de `localhostOnly`.

## 4. Frontend

### Páginas HTML

- `index.html` — título “Corporaciones CB”; bienvenida y navegación a Streaming, Comida, Joyería, Renta, Cuenta y Admin; no carga JS propio.
- `admin/index.html` — título “Panel de administración”; sección de administración y enlace a Cuentas; no carga JS propio.
- `admin/cuentas.html` — título “Cuentas y accesos”; búsqueda, resumen de servicios obligatorios faltantes, tarjetas, formulario y controles de importación/exportación; carga `assets/js/cuentas.js`.
- `streaming/index.html` — título “Streaming | Corporaciones CB”; encabezado/estado, sección de transmisión y reproductor, espectadores, chat placeholder y regreso al HUB; carga `assets/js/streaming.js`.
- `streaming/panel.html` — título “Panel de streaming”; secciones Estado, Clave de transmisión, Destinos y Grabaciones; carga `assets/js/panel.js`.
- `comida/index.html` — título “Comida”; plantilla de módulo con “Contenido próximamente” y regreso al HUB; sin JS propio.
- `joyeria/index.html` — título “Joyería”; plantilla de módulo con “Contenido próximamente” y regreso al HUB; sin JS propio.
- `renta/index.html` — título “Renta”; plantilla de módulo con “Contenido próximamente” y regreso al HUB; sin JS propio.
- `cuenta/index.html` — título “Cuenta”; plantilla de módulo con “Contenido próximamente” y regreso al HUB; sin JS propio.
- `/setup` genera su HTML y JavaScript desde `backend/routes/setup.js`; no tiene página HTML independiente.

### Comprobaciones específicas

- `streaming/index.html` **ya no contiene `TU-DOMINIO` ni una URL hardcodeada**. `assets/js/streaming.js` recibe `embedUrl` del backend y configura el iframe. No se confirmó que exista un dominio real y funcional; el endpoint local de estado devolvió 503.
- `assets/js/panel.js` llama a `/api/stream/status` con `Authorization` **si** encuentra `localStorage["token"]`; sin token envía la solicitud sin ese header. También manda el token al guardar la clave.
- `assets/js/cuentas.js` guarda keys en `localStorage`? **No.** `cacheRecord()` serializa metadatos de cuenta y omite clave y máscara; la clave se envía por POST al backend. Sin embargo, las solicitudes de cuentas no incluyen `Authorization`.
- La interfaz de cuentas compara los servicios obligatorios con la respuesta de `/api/cuentas`, pero el navegador local recibió 401 durante la revisión; por eso no pudo confirmar el resumen desde MongoDB.

## 5. Variables de entorno

Solo nombres, sin valores:

- `.env`: `JWT_SECRET`, `MONGO_URI`, `OWNCAST_URL`, `PORT`, `STREAM_KEY`.
- `.env.example`: `JWT_SECRET`, `MONGO_URI`, `OWNCAST_URL`, `PORT`, `STREAM_KEY`.

## 6. Git

- Existe repositorio Git: **sí**.
- Rama actual: `main`.
- Último commit: `77c5eb7702447e3b0611df26357b0b45705518fe` — `Initial commit: Corporaciones CB - estructura base, backend, streaming y cuentas`.
- `.env` está en `.gitignore`: **sí**; `git check-ignore` lo confirmó y `git ls-files` indicó que no está versionado.
- Antes de crear este informe, `git status --short` mostraba seis archivos modificados sin commit: `.env.example`, `admin/cuentas.html`, `assets/js/cuentas.js`, `assets/js/streaming.js`, `backend/routes/stream.js` y `streaming/index.html`. Son cambios existentes de sesiones previas; este informe es el único archivo creado para esta auditoría.

## 7. Fases

| Fase | Estado | Evidencia actual |
|---|---|---|
| Fase 0 — Hub | ✅ | HUB y navegación a los módulos implementados; los cuatro módulos de negocio aún son plantillas. |
| Fase 1 — Streaming público + panel | ✅ | Ambas páginas y sus scripts existen; chat y grabaciones siguen siendo placeholders. |
| Fase 2 — Owncast Railway (código; despliegue no verificable aquí) | ⏳ | Se consulta Owncast usando `OWNCAST_URL`, pero la comprobación local devuelve 503 y Railway no se verificó. |
| Fase 3 — Reproductor conectado | ⏳ | El iframe usa el `embedUrl` entregado por el backend, pero no se obtuvo un estado válido en la comprobación local. |
| Fase 4 — Panel conectado a API | ⏳ | El panel consulta estado y envía la clave con JWT; no hay flujo frontend de inicio de sesión/obtención del token y el estado local dio 503. |
| Fase 5 — OBS multi-RTMP (guía) | ✅ | `docs/OBS-MULTI-RTMP.md` existe; no verifica instalación ni destinos reales. |
| Fase 6 — Grabación/edición (guía) | ✅ | `docs/GRABACION-EDICION.md` y directorio de grabaciones existen; no hay archivos de grabación. |
| Fase 7 — Cuentas/keys en backend | ⏳ | Modelo y API existen; `GET /api/cuentas` respondió 401 porque la UI no envía JWT. Las claves no se devuelven completas en GET. |

## 8. Riesgos abiertos

`docs/AUDITORIA.md` anterior marcó explícitamente dos hallazgos como “Crítico”; el tercero de esta comparación es su hallazgo general de autenticación incompleta.

1. **Clave de streaming expuesta por GET y escritura pública — corregido en el código actual.** El estado no devuelve la clave completa y `POST /api/stream/key` usa `requireAdmin`/`requireAuth`. La operación sigue dependiendo de un usuario con rol `admin`.
2. **`/setup` públicamente accesible — corregido parcialmente.** Ahora requiere loopback y se bloquea tras configurar/conectar MongoDB. Sigue deliberadamente disponible desde la máquina local mientras el setup no se considere completado.
3. **Autenticación incompleta — corregido en las rutas sensibles, pendiente en el frontend.** Ya existen `requireAuth`/`requireAdmin` y se aplican a cuentas y escritura de clave. `assets/js/cuentas.js` no adjunta el JWT, por lo que su integración falla con 401. No se encontró una pantalla frontend de login ni un flujo que eleve el rol a `admin`.

Otros riesgos actuales:

- **Integración de cuentas no operativa desde su UI:** comprobación local de `GET /api/cuentas` = 401; no es un fallo de Mongo demostrado, sino una petición sin el JWT exigido.
- **Estado de Owncast no disponible en la comprobación:** `GET /api/stream/status` devolvió 503. El handler cubre URL inválida, fallo HTTP/red, timeout o respuesta con forma no esperada; el código no distingue esas causas en la respuesta pública.
- **Claves de cuentas en MongoDB:** `Cuenta.key` usa `select: false` y GET solo entrega máscara, pero el esquema no cifra el valor en reposo a nivel de aplicación.
- **Panel estático:** `streaming/panel.html` se sirve como archivo estático; las acciones sensibles sí dependen de la autorización del endpoint.
- **Pruebas automatizadas ausentes:** `npm test` es un placeholder que termina con error; no hay suite configurada.
- **Documentación desactualizada:** `docs/AUDITORIA.md` y `ARQUITECTURA.md` aún describen la URL `TU-DOMINIO`, estado fijo, falta de middleware y ausencia de Git, aunque el código/repositorio actual ya difiere.

## 9. Lo que falta / TODO

- **Comentarios `// TODO` en backend/frontend:** no se encontraron en `backend/`, `assets/` ni páginas HTML durante la búsqueda actual. Las menciones a TODO que aparecen en `docs/AUDITORIA.md` describen la auditoría anterior, no son TODO ejecutables actuales.
- **Módulos comida, joyería, renta y cuenta:** sus archivos HTML no están vacíos; son plantillas básicas con “Contenido próximamente” y enlace al HUB. Falta implementar funcionalidad de negocio.
- **Referencias faltantes:** no se encontraron recursos locales inexistentes en referencias `src`/`href` de HTML, `require()` relativo de CommonJS ni enlaces locales Markdown.
- **Pendientes funcionales principales:** resolver JWT en `assets/js/cuentas.js`, dar al administrador un flujo de inicio de sesión/rol, identificar por qué Owncast status responde 503 y validar el reproductor con el dominio real.

## 10. Próximo paso recomendado

1. Implementar el flujo de sesión de administrador y adjuntar el JWT en todas las solicitudes de `assets/js/cuentas.js`; probar GET/POST/DELETE con la API.
2. Diagnosticar el 503 de `/api/stream/status` con `OWNCAST_URL` configurada y respuesta real de Owncast; después validar que el iframe reproduce el canal.
3. Actualizar `docs/AUDITORIA.md` y `ARQUITECTURA.md` y reemplazar el script de pruebas placeholder por pruebas focalizadas de auth, status y filtrado de claves.
