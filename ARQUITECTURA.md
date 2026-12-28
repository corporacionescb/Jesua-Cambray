# Arquitectura actual — Corporaciones CB

> Actualizado: 26 de diciembre de 2026  
> Alcance: estado del código y documentación local; el despliegue externo y la conexión real con MongoDB no se verifican desde este archivo.

## 1. Objetivo

Ecosistema web con un HUB para los módulos de negocio, un módulo de streaming para un creador y una API Express/MongoDB para autenticación y cuentas de servicios.

## 2. Stack y ejecución

| Capa | Herramienta/estado |
|---|---|
| Servidor | Node.js y Express 5 |
| Persistencia | MongoDB mediante Mongoose |
| Autenticación | JWT firmado al iniciar sesión; middleware de verificación en rutas privadas |
| Frontend | HTML, CSS y JavaScript estáticos, sin framework |
| Streaming | Owncast previsto; URL del reproductor aún usa `TU-DOMINIO` |
| Inicio | `npm start` ejecuta `node backend/server.js` |
| Puerto | `process.env.PORT || 3000` |

El servidor intenta conectar MongoDB antes de escuchar y tiene un modo de configuración si la conexión falla. `express.static` sirve la raíz después de las rutas API y los filtros de acceso. No se detectó una carpeta `.git`; `.gitignore` existe, pero no se puede verificar el historial del repositorio.

## 3. Estructura

- `index.html`: HUB principal.
- `comida/index.html`, `joyeria/index.html`, `renta/index.html`, `cuenta/index.html`: plantillas mínimas con estilo compartido y retorno al HUB; aún no tienen funcionalidad de negocio.
- `streaming/index.html`, `streaming/panel.html`: vista pública y panel del creador.
- `streaming/grabaciones/`: carpeta para medios locales; se conserva `.gitkeep` y se ignoran sus demás archivos.
- `admin/index.html`, `admin/cuentas.html`: entrada de administración y registro de cuentas.
- `assets/css/`: `style.css` para HUB/cuentas y `streaming.css` para streaming.
- `assets/js/`: scripts de cuentas, panel y vista de streaming.
- `backend/server.js`, `backend/routes/`, `backend/models/`, `backend/middleware/`: servidor, rutas, esquemas y controles de acceso.
- `docs/`: guías de OBS, grabación/edición y auditoría.
- `.env`: configuración local; ignorada por Git. No copiar sus valores a documentación.
- `.env.example`: plantilla con `MONGO_URI`, `JWT_SECRET`, `PORT` y `STREAM_KEY`.

## 4. Backend y acceso

Routers montados:

| Ruta | Función |
|---|---|
| `/api/health` | Estado básico de la API. |
| `/api/auth/register`, `/api/auth/login` | Registro y login; el login devuelve JWT. |
| `/api/stream/status` | Devuelve `online`, `viewers`, `hasKey` y `streamKeyMasked`; no devuelve la clave completa. |
| `/api/stream/key` | Escritura de clave con rol admin; actualiza memoria/`process.env` y persiste en la colección `config` cuando MongoDB está conectado. |
| `/api/cuentas` | GET/POST/DELETE de cuentas, con `localhostOnly` y JWT. El campo `key` no se incluye en GET. |
| `/setup` | Configuración inicial, solo loopback; queda bloqueada cuando la conexión está configurada y funciona. |

`requireAuth` valida `Authorization: Bearer <token>` y `requireAdmin` comprueba `role === 'admin'`. Registro asigna el rol `cliente`; promover al creador a admin requiere hacerlo fuera de la interfaz actual.

Modelos Mongoose:

- `User`: nombre, email, contraseña hasheada por la ruta de registro, teléfono, rol, direcciones y fecha de creación.
- `Cuenta`: servicio, usuario, clave, nota, estado y fecha de actualización.
- `Config`: registro singleton de configuración de streaming con clave y fecha de actualización.

## 5. Frontend y documentación

- El HUB enlaza Streaming, Comida, Joyería, Renta, Cuenta y Admin.
- La vista pública consulta estado cada 15 segundos; el estado real de Owncast todavía no está integrado.
- El panel consulta el estado, acepta un token guardado bajo `localStorage["token"]`, permite guardar/copiar una clave escrita y no la almacena en `localStorage`.
- La interfaz de cuentas aún no adjunta JWT en sus solicitudes; recibirá 401 hasta que se integre el token de login.
- Las selecciones de destinos de streaming se guardan localmente; no configuran OBS ni servicios externos.
- `docs/OBS-MULTI-RTMP.md` y `docs/GRABACION-EDICION.md` son guías; no prueban que OBS, Owncast o una grabación estén configurados.

## 6. Fases

| Fase | Estado | Observación |
|---|---|---|
| 0 — HUB | ✅ | HUB y navegación implementados; los módulos de negocio solo tienen plantillas. |
| 1 — Streaming público + panel | ✅ | Interfaces creadas; chat y grabaciones siguen siendo placeholders. |
| 2 — Owncast Railway | ⏳ | El despliegue no se verifica desde el código y el iframe conserva `TU-DOMINIO`. |
| 3 — Reproductor conectado | ⏳ | Iframe y polling existen; el backend todavía devuelve `online: false` y `viewers: 0`. |
| 4 — Panel conectado a API | ⏳ | Estado y guardado de clave están conectados; se necesita JWT admin y no hay login frontend que lo guarde automáticamente. |
| 5 — OBS multi-RTMP | ✅ | Guía escrita; instalación, destinos y bitrate real no verificados. |
| 6 — Grabación/edición | ✅ | Guía escrita y carpeta preparada; no hay archivos de grabación. |
| 7 — Cuentas/keys en backend | ✅ | Modelos y API implementados; la UI de cuentas aún necesita enviar JWT y la conexión real no se ha validado aquí. |

## 7. Riesgos y pendientes de seguridad

- `/api/stream/status` es público, pero solo devuelve metadatos y una máscara; `/api/stream/key` exige admin. No reutilizar ni volver a exponer la clave completa en respuestas o logs.
- `/setup` limita el acceso a loopback y bloquea el formulario tras una configuración funcional. Mantenerlo deshabilitado fuera de la configuración inicial.
- La página del panel de streaming es estática y públicamente servible; las operaciones sensibles dependen de JWT y rol admin.
- Registro y login son públicos. El registro crea usuarios cliente y no hay una pantalla que promueva el creador a admin.
- La UI de cuentas aún no adjunta JWT, por lo que la API protegida no funciona desde esa página hasta completar su integración.
- Las claves se guardan como cadenas en MongoDB con `select:false`; eso evita su inclusión accidental en consultas normales, pero no es cifrado a nivel de aplicación.
- `cors()` continúa habilitado globalmente; mantener autorización en los endpoints sensibles.
- `.env` está en `.gitignore`, pero no hay repositorio Git detectable en esta carpeta para revisar archivos ya versionados.
- El script `npm test` sigue siendo un placeholder; no hay suite automatizada.

## 8. Próximos pasos

1. Crear la pantalla de login/gestión de sesión, guardar el token bajo una clave acordada y adjuntarlo desde `assets/js/cuentas.js`.
2. Asignar el rol admin al creador de forma controlada y probar cuentas/streaming contra MongoDB real.
3. Configurar el dominio real de Owncast, conectar el estado real y verificar OBS, destinos y grabaciones en un ensayo.
