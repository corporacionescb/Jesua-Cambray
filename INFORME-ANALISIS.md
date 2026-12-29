# Informe de análisis — Corporaciones CB

## 1. Resumen ejecutivo

- El proyecto tiene una aplicación Express/Mongoose funcional a nivel de código, páginas estáticas para el HUB, streaming y administración, y scripts PowerShell de apoyo.
- La API de streaming ya consulta Owncast y `/api/stream/status` entrega estado y espectadores; la clave completa no aparece en su respuesta.
- El panel puede guardar una clave mediante una ruta que exige rol admin, pero tras reiniciar el proceso el estado no recupera consistentemente la clave guardada en MongoDB.
- El HUB tiene la composición PCB clara, efectos de entrada y navegación accesible por enlaces; en 900 × 400 px cuatro tarjetas se superponen con el centro.
- Las páginas de Comida, Joyería, Renta y Cuenta son plantillas informativas, no funcionalidades de negocio completas.
- Riesgos principales: `/api/cuentas` no exige rol admin, `/api/auth/make-admin` solo restringe por loopback, y login/registro carecen de rate-limit y validación fuerte.
- `cors()` permite cualquier origen y el servidor publica por estáticos recursos de documentación y scripts; las claves guardadas en MongoDB no están cifradas a nivel de aplicación.
- Las prioridades más urgentes son: **1)** cerrar autorización de cuentas y promoción de admins; **2)** limitar intentos y validar entradas de autenticación/configuración; **3)** corregir persistencia/UX del streaming y el solapamiento del HUB.

## 2. Inventario de archivos analizados

Rutas relativas a la raíz del proyecto. Se excluyeron `node_modules`, `.git` y valores de configuración sensible.

### Manifiestos, configuración y documentación

- `package.json` — dependencias directas y comandos npm.
- `package-lock.json` — metadatos y dependencias raíz; no se revisó cada dependencia transitiva.
- `.gitignore` — reglas de exclusión de archivos.
- `.env.example` — se compararon solo nombres de variables; no se reprodujeron valores.
- `ARQUITECTURA.md` — descripción de arquitectura y estado anterior.
- `docs/AUDITORIA.md` — auditoría anterior, contrastada con el código actual.
- `docs/GRABACION-EDICION.md` — guía de grabación y edición.
- `docs/OBS-MULTI-RTMP.md` — guía de configuración de destinos en OBS.

### HUB y módulos estáticos

- `index.html` — estructura del HUB y sus seis enlaces.
- `assets/css/hub.css` — estilos, responsive, PCB y animaciones del HUB.
- `assets/js/hub.js` — boot, efectos de puntero, spotlight y ripple.
- `comida/index.html` — plantilla del módulo de comida.
- `joyeria/index.html` — plantilla del módulo de joyería.
- `renta/index.html` — plantilla del módulo de renta.
- `cuenta/index.html` — plantilla del módulo de cuenta.

### Streaming

- `streaming/index.html` — página pública del canal, iframe y placeholder de chat.
- `streaming/panel.html` — panel del creador y sus controles.
- `assets/css/streaming.css` — estilos de página pública y panel.
- `assets/js/streaming.js` — consulta del estado público y asignación del iframe.
- `assets/js/panel.js` — estado, guardado de clave y preferencias locales de destinos.

### Administración

- `admin/index.html` — entrada al panel y enlace a cuentas.
- `admin/login.html` — formulario de autenticación de administrador.
- `admin/cuentas.html` — UI de cuentas y cuentas obligatorias.
- `assets/js/admin-auth.js` — login, sesión local y salida del panel.
- `assets/js/cuentas.js` — carga, edición local, sincronización, importación y exportación.
- `assets/css/style.css` — estilos generales, módulos y cuentas.

### Backend

- `backend/server.js` — Express, conexión MongoDB, rutas, controles y estáticos.
- `backend/routes/auth.js` — registro, login, promoción de rol y perfil.
- `backend/routes/stream.js` — estado Owncast y escritura de clave.
- `backend/routes/cuentas.js` — lectura, upsert y eliminación de cuentas.
- `backend/routes/setup.js` — formulario local de configuración MongoDB.
- `backend/middleware/auth.js` — verificación JWT y rol admin.
- `backend/middleware/localhostOnly.js` — filtro de loopback, host y origen.
- `backend/models/User.js` — esquema de usuario.
- `backend/models/Cuenta.js` — esquema de cuenta de servicio.
- `backend/models/Config.js` — configuración de streaming.

### Scripts

- `scripts/setup-local.ps1` — registro/promoción/login de una cuenta local y comprobaciones API.
- `scripts/check-owncast.ps1` — consulta directa a la API pública de estado Owncast.
- `scripts/check-streaming.ps1` — comprobaciones de backend, stream y página pública.

### Archivos no leídos o no existentes

- `.env` — contenido no inspeccionado; solo se extrajeron nombres de variables, nunca valores.
- `ESTADO-ACTUAL.md` — no leído; documento local no rastreado cuyo contenido no era necesario para analizar rutas o UI y podría incluir datos operativos.
- `estado-proyecto.md` — snapshot previo de fuentes; no se usó como autoridad frente al código ejecutable.
- `README.md` — **NO EXISTE** en el inventario actual.
- No se encontró una suite de pruebas automatizadas.

## 3. Análisis del HUB (index.html + assets/css/hub.css + assets/js/hub.js)

### 3.1 Estructura HTML

Árbol principal de `index.html`:

```text
html.hub-document[lang=es]
└─ body.hub-page
   ├─ div.hub-ambient[aria-hidden]
   ├─ svg.hub-pcb-layer[aria-hidden]
   ├─ div.hub-cursor-light[aria-hidden]
   └─ main.hub-stage
      ├─ section.hub-center[aria-labelledby=hub-title]
      │  ├─ kicker
      │  ├─ logo-mark SVG decorativo
      │  ├─ h1#hub-title
      │  └─ tagline
      └─ nav.hub-grid.hub-orbit[aria-label]
         └─ seis enlaces .hub-card: Streaming, Comida, Joyería,
            Renta, Cuenta y Admin
```

Los selectores `.hub-header`, `.hub-brand`, `.hub-container`, `.hub-main`, `.hub-hero`, `.hub-eyebrow` y `.hub-footer` (aprox. `hub.css:59-205`, `424-445`) pertenecen a la estructura previa y no tienen elementos correspondientes en el HTML actual. También quedan reglas de esos bloques dentro de `@media` para pantallas pequeñas.

Los elementos presentes en el HTML tienen estilos; los SVG de marca, tarjetas y PCB son decorativos y están ocultos a tecnologías asistivas mediante `aria-hidden="true"`. Los seis enlaces conservan texto visible suficiente para identificar su destino.

### 3.2 CSS

- `hub.css` conserva una primera composición oscura antigua y luego añade la constelación y el tema PCB claro. Hay redefiniciones de `.hub-page` en aprox. líneas 5 y 938; `.hub-page::before` en 23 y 946; `.hub-logo` en 85 y 638. La última cascada aclara la página, pero mantener los tres temas/bloques en una sola hoja dificulta saber qué reglas siguen vigentes.
- Reglas antiguas para `.hub-header`, `.hub-brand`, `.hub-footer` y `.hub-hero` no coinciden con el HTML actual. La regla antigua `.hub-grid { grid-template-columns: ... }` y el breakpoint `max-width:900px` (aprox. 205, 473) son parcialmente inertes porque `.hub-orbit` se vuelve `display:block` en el layout de escritorio y recibe su propia cuadrícula en el breakpoint posterior.
- Los delays genéricos `.hub-card:nth-child(...)` y `hub-card-enter` (aprox. 230-235 y 468) se sobreescriben en `.hub-orbit .hub-card` y en las reglas de boot posteriores.
- Hay tres bloques `prefers-reduced-motion` (aprox. 537, 932 y 1154). No se contradicen directamente, pero sus responsabilidades están repartidas y duplicadas.
- `--hub-violet` (línea 7) solo se declara; no aparece consumida. `--hub-muted`, `--hub-cyan` y `--hub-text` sí se usan.
- El foco usa `outline: #a9f6ff` (aprox. línea 305), casi indistinguible del fondo claro. Contraste medido: **1.13:1** contra `#f4f7fb`.
- El texto del logo usa un gradiente con `#0ea5e9` (aprox. línea 1015): ese tramo tiene **2.58:1** contra el fondo claro, menor que el mínimo **3:1** para texto grande. Los tramos azul e índigo medidos tienen 4.81:1 y 5.85:1.
- El texto secundario de tarjetas mantiene buen contraste sobre la superficie oscura: `#9ba8bc` ≈ 7.85:1 y kicker `#718198` ≈ 4.77:1 sobre `#0b111c`.

### 3.3 JavaScript

- `hub.js:2-20`: detecta `prefers-reduced-motion`, consulta `cb_boot_done`, asigna clase de primera visita/visita posterior y guarda la marca aproximadamente a los 4.25 s. Los fallos de acceso a `localStorage` están capturados.
- `hub.js:23-79`: en puntero fino actualiza la luz de fondo, calcula paralaje con `requestAnimationFrame` y actualiza spotlight de cada tarjeta.
- `hub.js:82-95`: añade un ripple temporal al presionar una tarjeta; el nodo se elimina después de 650 ms.
- No hay lógica muerta evidente en el script cargado. Los listeners se registran una sola vez; la animación rAF se detiene al alcanzar sus objetivos y los ripples se limpian con timeout.
- No hay llamadas de red ni manejo de errores de API en el HUB; los únicos errores capturados corresponden a `localStorage`.

### 3.4 UX / Navegación

- Los nombres y descripciones explican qué abre cada tarjeta; todas son anchors nativos y funcionan con Tab/Enter. No hace falta `aria-label` redundante porque el texto visible ya nombra cada destino.
- El foco existe, pero el color actual tiene contraste insuficiente sobre la placa blanca.
- En primera visita, la última tarjeta comienza a los 3.5 s y su animación dura 620 ms: aparece aproximadamente a los **4.12 s**. La marca se guarda a los 4.25 s. La visita posterior concluye alrededor de 0.63 s. El boot es vistoso, pero la primera visita demora varios segundos antes de que toda la navegación esté estable.
- Medición en navegador: a **900 × 400 px**, las tarjetas 1, 2, 5 y 6 se cruzan geométricamente con el área del logo. A 900 × 600 y 1440 × 900 no se detectó ese cruce.

### 3.5 Problemas detectados

1. **`assets/css/hub.css:303-305` — Baja.** El outline cian claro casi desaparece en el fondo blanco. Usar un color de foco oscuro o doble contorno con separación y contraste verificable.
2. **`assets/css/hub.css:1013-1015` — Media.** El tramo cian del logotipo cae a 2.58:1. Oscurecer ese stop o añadir una base/sombra que conserve 3:1 en todo el texto grande.
3. **`assets/css/hub.css:798-820` — Media.** La regla para alturas ≤650 px reduce tarjetas, pero el mínimo de 126 px no evita el cruce al centro en 900 × 400. Añadir un breakpoint de altura más baja, reorganizar la constelación o permitir scroll en ese rango.
4. **`assets/css/hub.css:1-537, 548-932, 938-1174` — Baja.** Hay estilos antiguos y overrides de tema mezclados; retirar reglas realmente huérfanas y consolidar media queries para reducir regresiones.
5. **`assets/css/hub.css:7` — Baja.** `--hub-violet` está sin uso; eliminarla o conectarla a un componente que realmente la necesite.
6. **`assets/js/hub.js:16-20` — Baja.** Una navegación/cierre antes de 4.25 s vuelve a reproducir el boot en la siguiente visita. Es comportamiento menor; guardar al finalizar la animación real o aceptar explícitamente esta repetición.

## 4. Análisis de STREAMING

### 4.1 Estructura HTML

La página pública contiene encabezado con retorno al HUB y estado, sección de transmisión con contador e iframe `#owncast-player`, sección de chat placeholder y enlace al HUB. El iframe tiene `title`, pero no tiene texto/estado de carga. El panel del creador contiene secciones de estado, clave, destinos y grabaciones; posee un enlace de login condicionado por JS.

### 4.2 CSS

- `assets/css/streaming.css` define tema oscuro y componentes específicos del reproductor/panel. Los breakpoints son `max-width:760px` para una columna y `max-width:480px` para encabezado/controles apilados.
- No se observan reglas de tema contradictorias ni bloques de media repetidos. Las páginas pública y de panel comparten la hoja; varios estilos son específicos de cada componente.
- El iframe conserva `aspect-ratio:16/9`, ancho y alto al 100%; la caja responde al ancho. No hay un estilo de carga/error que ocupe o anuncie el espacio del reproductor antes de asignar `src`.
- Hay foco visible para botones, checkboxes, enlaces y nombre de canal. No se halló un problema de contraste evidente en la paleta oscura: `#aeb9c9` sobre `#10151f` ≈ 9.21:1.

### 4.3 JavaScript

- `assets/js/streaming.js:5-38` consulta `/api/stream/status` al iniciar y cada 15 s, asigna `embedUrl`, actualiza online/espectadores y solo escribe errores en consola. No presenta error visible si la API falla.
- `assets/js/panel.js:14-57` determina el estado admin desde `localStorage`, consulta estado y forma el placeholder de clave.
- `assets/js/panel.js:61-98` guarda las casillas de destinos en `localStorage`; no configura OBS, Owncast, YouTube ni Twitch.
- `assets/js/panel.js:118-160` envía la clave a `/api/stream/key` con Bearer token y maneja 401/403/errores. La clave escrita no se guarda en `localStorage`.
- Ambos scripts hacen polling cada 15 s. No hay manejo de cancelación para una solicitud que tarde más que el intervalo.
- El chat placeholder no tiene script, iframe ni lógica que lo active: solo comunica que el chat estará disponible cuando haya transmisión.

### 4.4 UX / Navegación

- El reproductor tiene título accesible; sin embargo, permanece visualmente vacío durante la consulta inicial y no anuncia “cargando”, “no disponible” ni un fallo de Owncast.
- La página pública no enlaza al panel. Tampoco hay enlace al panel desde `admin/index.html`; por tanto `streaming/panel.html` queda huérfano de la navegación normal, aunque se puede abrir por URL y enlaza al login cuando hace falta.
- La opción “Copiar” requiere que el usuario escriba la clave en el campo; no copia la máscara, lo cual evita copiar un valor inútil.
- El placeholder de clave duplica la máscara: backend devuelve `••••` más los últimos cuatro caracteres (`backend/routes/stream.js`, aprox. línea 48), mientras que `assets/js/panel.js:53-54` antepone otro `••••`. El resultado visual muestra ocho puntos antes de los últimos cuatro.

### 4.5 Problemas detectados

1. **`assets/js/panel.js:53-54` y `backend/routes/stream.js:48` — Baja.** Se antepone una máscara a un valor que ya viene prefijado. Normalizar el contrato (solo sufijo o máscara completa) en un solo lado.
2. **`backend/routes/stream.js:5-23, 41-50` — Media.** `getStreamKey()` consulta Mongo/config, pero no se usa en `/status`; la respuesta solo mira `process.env.STREAM_KEY`. Tras reiniciar, una clave persistida solo en Mongo puede aparecer como inexistente. Usar una única función de lectura y manejar su error explícitamente.
3. **`streaming/index.html:31-37` y `assets/js/streaming.js:7-34` — Media.** No hay estado visible de carga/fallo. Añadir estados accesibles y limpiar el estado cuando `embedUrl` no sea válido o Owncast esté inalcanzable.
4. **`streaming/index.html:41-45` — Media.** El chat es solo texto placeholder y no tiene integración. Mantenerlo claramente identificado como futuro o conectar un embed soportado por Owncast.
5. **`streaming/index.html:48` y `streaming/panel.html:85` — Baja.** No hay enlace de navegación pública/admin hacia el panel. Añadirlo en un lugar accesible solo a administradores o documentar una URL operativa.
6. **`backend/routes/stream.js:25-51` — Media.** Ante fallo de Owncast, `/status` sigue respondiendo HTTP 200 con `error: "owncast_unreachable"` y estado offline. Documentar este contrato y distinguir error de configuración/conectividad para monitoreo.

## 5. Análisis de ADMIN

### 5.1 Estructura HTML

- `admin/login.html`: encabezado, formulario etiquetado de correo/contraseña, estado accesible y retorno al HUB.
- `admin/index.html`: encabezado, identidad de sesión, botón de salida y navegación con enlace únicamente a `cuentas.html`.
- `admin/cuentas.html`: aviso localhost/login, búsqueda, importación/exportación, resumen de obligatorias, lista de cuentas y formulario de cuenta personalizada.
- Las páginas emplean `lang="es"` y los campos principales tienen labels. Los mensajes de estado usan `role="status"`/`aria-live`.

### 5.2 CSS

- `assets/css/style.css` combina estilos generales de módulos con estilos de cuentas/admin; no se encontraron bloques de tema opuestos.
- Breakpoints: `max-width:480px` para encabezados generales y `max-width:640px` para toolbar/formulario de cuentas. La grilla de tarjetas usa `auto-fit/minmax(260px,1fr)`.
- El foco está definido en `.accounts-main :focus-visible` (aprox. línea 313). No se detectaron variables CSS declaradas y sin consumo en `style.css`.
- La pantalla admin hereda estilos genéricos; no hay una hoja separada de administración. Es una elección sencilla, pero aumenta acoplamiento con cambios de estilos de otras páginas.

### 5.3 JavaScript

- `assets/js/admin-auth.js:4-35` envía login, acepta solo la respuesta con rol admin y guarda JWT/usuario en `localStorage`.
- `assets/js/admin-auth.js:40-58` controla la vista admin según los datos locales y permite cerrar sesión eliminando esos datos. No verifica el token con `/api/auth/me` antes de mostrar la página; la autorización real debe seguir siendo del backend.
- `assets/js/cuentas.js:4-44` declara servicios obligatorios y cuentas locales iniciales. `Owncast docs`, `OBS` y `PS5/PlayStation` no coinciden exactamente con `Owncast`, `OBS Studio` y `PlayStation`; el resumen puede contar como faltantes servicios ya guardados con los nombres predeterminados.
- `assets/js/cuentas.js:64-82` adjunta JWT y redirige ante 401. `cacheRecord()` excluye claves, por lo que la caché/exportación local no guarda la clave completa.
- `assets/js/cuentas.js:300-350` envía servicio, usuario, clave, nota y estado al backend. Categoría y URL solo viven en la caché local; al reconstruir una cuenta desde Mongo se pierde esa metadata y se crea un placeholder sin URL (`434-468`).
- No hay listener ni `fetch` DELETE en `cuentas.js`; la ruta DELETE existe en backend pero no está expuesta en la UI.

### 5.4 UX / Navegación

- `admin/index.html` **no** enlaza a `streaming/panel.html`; solo a `admin/cuentas.html`.
- `streaming/panel.html` es una ruta huérfana de la navegación ordinaria. El HUB enlaza al canal público, no al panel.
- `admin/login.html` es alcanzable desde la página de cuentas y desde el aviso de login del panel.
- `localhostOnly` protege la página de cuentas y sus rutas API, además de `/setup` y `/api/auth/make-admin`. No protege de forma general las páginas estáticas `admin/index.html`, `admin/login.html` o `streaming/panel.html`; esas vistas dependen de JavaScript para redirigir/ocultar. Eso no sustituye la autorización del endpoint.
- La API de cuentas exige JWT y loopback, pero no exige rol admin. Un usuario con rol cliente autenticado desde loopback puede operar el CRUD aunque la UI diga “solo admin”.
- El resumen de servicios obligatorios puede ser falso por las diferencias de nombres señaladas arriba.

### 5.5 Problemas detectados

1. **`backend/routes/cuentas.js:9` — Alta.** Se aplica `requireAuth`, pero no `requireAdmin`; el CRUD sensible queda disponible a cualquier usuario autenticado que pase el filtro local. Añadir autorización por rol en todas las operaciones.
2. **`backend/routes/auth.js:51-69` — Alta.** `/api/auth/make-admin` solo aplica `localhostOnly`, no JWT ni control de inicialización de una sola vez. Limitarlo a un flujo bootstrap explícito y deshabilitarlo tras promover la cuenta inicial.
3. **`assets/js/cuentas.js:25,28,31,396-405` — Media.** Tres nombres por defecto no corresponden a la lista obligatoria y producen faltantes falsos. Normalizar alias o usar identificadores estables por servicio.
4. **`assets/js/cuentas.js:310-326,434-468` y `backend/routes/cuentas.js:29-55` — Media.** Categoría/URL de cada cuenta no se sincronizan con Mongo; al recargar pueden perderse o quedar vacías. Acordar un modelo API que persista los campos que la UI promete conservar.
5. **`assets/js/cuentas.js:300-355` — Baja.** No hay control de eliminación en UI aunque existe `DELETE /api/cuentas/:servicio`. Añadirlo solo después de cerrar autorización y con confirmación accesible.
6. **`admin/index.html:21-23` — Baja.** Falta navegación al panel del creador, por lo que la ruta queda oculta. Añadir una entrada segura si el panel debe ser parte del flujo normal.
7. **`assets/js/admin-auth.js:28-29,43-58` — Media.** JWT se almacena en `localStorage`, accesible ante XSS, y la pantalla confía en el rol del objeto local. Preferir cookie HttpOnly/SameSite o reforzar CSP y validar sesión con API; nunca confiar en el rol del navegador.

## 6. Análisis del BACKEND

### Contrato de endpoints

| Método/ruta | Auth y restricciones | Respuesta observada |
|---|---|---|
| `GET /api/health` | Pública | 200 con `message`; no informa estado MongoDB ni Owncast. |
| `POST /api/auth/register` | Pública | Body `name,email,password` y opcional `phone`; 201 con usuario sin password; 400 si faltan datos/duplicado; 500 puede incluir `err.message`. |
| `POST /api/auth/login` | Pública | Body `email,password`; 200 con JWT y usuario; 400 para credenciales incorrectas; 500 puede incluir `err.message`. |
| `POST /api/auth/make-admin` | `localhostOnly`, sin JWT | Body `email`; actualiza rol y devuelve `{ok,email}`; también 400/404/500. |
| `GET /api/auth/me` | `requireAuth` | Devuelve claims del JWT sin propiedad `password`; no vuelve a cargar el usuario de Mongo. |
| `GET /api/stream/status` | Pública | Consulta Owncast con timeout de 5 s; devuelve `online,viewers,version,hasKey,streamKeyMasked,embedUrl,rtmpUrl` y `error` cuando falla Owncast. Nunca serializa la clave completa. |
| `POST /api/stream/key` | `requireAdmin` | Body `key` o `streamKey`; 200 `{ok:true,persisted:true}`, 400 por clave inválida, 503 si Mongo no está disponible/no persiste. Antes del intento de persistencia actualiza caché y `process.env`. |
| `GET /api/cuentas` | `localhostOnly` + JWT, sin rol admin | Array con servicio, usuario, nota, estado, `updatedAt`, `hasKey` y últimos cuatro caracteres; no incluye clave completa. |
| `POST /api/cuentas` | `localhostOnly` + JWT, sin rol admin | Upsert por servicio; body servicio/usuario/key/nota/estado; 200 `{ok:true}`, 400 por campos inválidos, 500 genérico. |
| `DELETE /api/cuentas/:servicio` | `localhostOnly` + JWT, sin rol admin | 200 `{ok:true}`, 404 si no existe, 500 genérico. |
| `GET /setup` / `POST /setup` | `localhostOnly`; sin JWT | Entrega formulario; POST prueba la conexión y escribe `MONGO_URI` en `.env`; devuelve mensaje o error de conexión. |
| `GET /admin/cuentas.html` | `localhostOnly` | Sirve la página de cuentas. Las páginas admin restantes son estáticos normales. |

### Hallazgos del servidor y validación

- `backend/server.js:21` usa `cors()` sin allowlist; por defecto acepta solicitudes de cualquier origen.
- `backend/server.js:37-51` bloquea `/backend` y `/node_modules`, pero luego sirve la raíz completa. `docs/`, `scripts/`, manifiestos y páginas estáticas quedan potencialmente publicados. Express static ignora dotfiles por defecto, pero conviene servir una carpeta pública/allowlist en lugar de depender de ese comportamiento.
- No hay rate-limit en `/api/auth/register` ni `/api/auth/login` (`backend/routes/auth.js:10,29`).
- Registro/login llaman `.toLowerCase()` sin validar que `email` sea string; no limitan longitud de email/password ni validan tipos de `name`/`phone`. Entradas mal formadas pueden terminar como 500.
- Cuentas y stream sí validan algunos tipos/estados, pero no limitan longitud de strings de forma explícita. `/setup` solo comprueba campos truthy; `host` y `db` no tienen validación de formato.
- Los errores de auth y setup pueden devolver texto interno de excepción (`auth.js:25,45`, `setup.js:119-122`). Cuentas y persistencia de streaming responden mensajes genéricos y registran el nombre del error.
- La configuración fallback `MONGO_URI_FALLBACK` se consulta en `backend/server.js:67`, pero no aparece entre las variables del `.env.example` actual.
- `GET /api/health` devuelve “funcionando” aunque MongoDB no esté conectado y la app esté en modo setup; no equivale a readiness.
- Las claves de streaming y cuentas se guardan como texto en MongoDB. `select:false` reduce inclusiones accidentales, pero no cifra datos en reposo a nivel de aplicación.

## 7. Análisis de SEGURIDAD

- **Secretos literales:** una búsqueda heurística de patrones de claves/token en fuentes revisadas no encontró coincidencias. No se inspeccionó el contenido de `.env` ni el historial remoto, por lo que esto no demuestra que nunca se hayan subido secretos.
- **Protección local:** `.gitignore` ignora `node_modules` y `.env`, pero no patrones como `.env.local`/`.env.production`; ampliar la regla y permitir explícitamente solo la plantilla de ejemplo.
- **Variables de entorno:** el código usa `PORT`, `MONGO_URI`, `MONGO_URI_FALLBACK`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `DNS_SERVERS`, `OWNCAST_URL`, `STREAM_KEY` y `RTMP_URL`. `.env.example` incluye todas salvo `MONGO_URI_FALLBACK`. Solo se compararon nombres, no valores. `OWNCAST_ADMIN_PASSWORD` no se usa en el código revisado.
- **Rutas:** `/api/stream/key` exige `requireAdmin`; `/api/stream/status` es público pero entrega solo máscara/estado. `/api/cuentas` aplica JWT y loopback, pero carece de rol admin. `/api/auth/make-admin` y `/setup` dependen solo de loopback.
- **CORS:** abierto a todos los orígenes en `server.js:21`; definir orígenes permitidos explícitos para el despliegue. CORS no reemplaza auth.
- **JWT:** duración predeterminada de 7 días (`auth.js:39`); se firma con `JWT_SECRET` y middleware lo verifica. No hay revocación ni revalidación de rol contra Mongo, por lo que una sesión puede mantener claims hasta expirar. El token se guarda en `localStorage` desde el navegador.
- **Hash de contraseñas:** `bcryptjs` con costo 10 (`auth.js:20`). La contraseña se compara con bcrypt en login; el modelo no configura `select:false` para `password`, aunque las rutas revisadas no devuelven el documento completo en respuestas normales.
- **Rate-limit y enumeración:** no hay limitador para login/registro. El registro distingue email ya registrado; facilita enumeración y abuso automatizado.
- **Setup:** ruta local sin JWT que acepta datos y reescribe `.env`; valida poco `host`/`db` y puede devolver errores de Mongo. Validar entradas y restringir/desactivar explícitamente después del bootstrap.
- **Archivos estáticos:** bloquear backend/node_modules no evita publicar `scripts/` y `docs/`. La página de cuentas tiene protección específica; el panel de streaming y el admin index son HTML estático y la protección visual del frontend no es un límite de seguridad.
- **Scripts:** `scripts/setup-local.ps1` recibe contraseña como parámetro y muestra el JWT en consola. Evitar credenciales en argumentos/historial y no imprimir tokens; si se ejecuta, proteger la terminal/logs.
- `backend/server.js:4-6` registra el valor configurado de `DNS_SERVERS`; evitar volcar configuración de infraestructura completa en logs.

## 8. Análisis de deuda técnica y mantenibilidad

- Los archivos más grandes de la superficie revisada son `assets/css/hub.css` (1174 líneas) y `assets/js/cuentas.js` (577 líneas). El CSS mezcla diseño antiguo, overrides de constelación, tema PCB y múltiples media queries; el JS de cuentas concentra normalización, UI, caché, red, importación y exportación.
- Hay duplicación funcional moderada entre los dos scripts de streaming: ambos consultan estado cada 15 s y actualizan elementos equivalentes, aunque sirven vistas diferentes.
- `ARQUITECTURA.md` y `docs/AUDITORIA.md` contienen afirmaciones desactualizadas: describen URL placeholder, API de streaming sin integración y falta de middleware JWT, aunque el código actual ya avanzó.
- No hay pruebas automatizadas. `npm test` es un placeholder que termina con error (`package.json`).
- No hay scripts de lint, formato ni type-check; el frontend es JavaScript sin tipos.
- Dependencias directas declaradas: `bcryptjs`, `cors`, `dotenv`, `express`, `jsonwebtoken`, `mongoose`. Todas aparecen usadas en backend. No se puede afirmar si están desactualizadas sin consultar el registro npm; el archivo lock fija la instalación.
- No hay campo `engines` para declarar la versión mínima de Node. Express 5 y el `fetch` global del backend requieren un runtime moderno (Node 18+).
- Faltan comandos reproducibles para verificación de formato, pruebas de rutas, chequeo de configuración y validación del frontend.

## 9. Análisis de accesibilidad

- Las páginas HTML revisadas declaran `lang="es"`.
- Los enlaces del HUB tienen texto visible descriptivo; SVG decorativos y patrón PCB llevan `aria-hidden`, evitando nombres redundantes. El iframe público tiene `title`.
- Formularios de login/cuentas tienen labels; panel incluye `fieldset`/`legend` para destinos. Mensajes de estado usan `role="status"` o `aria-live`.
- HUB: foco cian claro sobre fondo claro ≈ **1.13:1** y no es suficientemente perceptible. Corregir el outline.
- HUB: un stop del gradiente del título queda en **2.58:1** contra la placa; los otros stops medidos sí superan 3:1 para texto grande. Mejorar el contraste de todo el recorrido.
- Tarjetas sobre superficie oscura y textos secundarios medidos tienen contraste suficiente (≈4.77:1 o superior en las combinaciones representativas).
- Streaming tiene focos visibles de 2 px con offset; los controles de clave tienen label y los mensajes de guardado se anuncian. El contenido del iframe depende de Owncast y no se audita el árbol accesible externo.
- `prefers-reduced-motion` está considerado en CSS y JS; con esa preferencia se omite el boot, se detienen pulsos y se elimina el ripple.
- El placeholder de chat se anuncia, pero no hay chat funcional. No se detectó alt faltante en imágenes informativas; los SVG inspeccionados son ornamentales y se ocultan correctamente.

## 10. Análisis de responsive

- **HUB:** escritorio desde 900 px usa escenario `100dvh` y overflow oculto; bajo 900 px permite scroll y usa 2 columnas, bajo 540 px 1 columna. Hay además ajuste para altura ≤650 px.
- Medido: 1440 × 900, 1280 × 720 y 900 × 600 no presentan cruce de tarjetas con el logo; 900 × 400 sí presenta cruces entre logo y tarjetas superiores/inferiores. En 768 × 800 y 390 × 844 hay scroll vertical esperado; no se detectó overflow horizontal.
- **Streaming/panel:** a 760 px se colapsa el canal a una columna; a 480 px se apilan encabezado y controles. No se observó un hueco de breakpoint evidente, pero faltan estados de carga y error del iframe.
- **Admin/cuentas:** estilos generales usan 480 px; cuentas usa 640 px y columnas adaptables de mínimo 260 px. El formulario pasa a una columna en móvil.
- El problema prioritario de responsive está en alturas bajas de escritorio, no en la anchura estándar móvil/tablet.

## 11. Plan de acción priorizado

| Prioridad | Área | Problema | Archivo(s) | Esfuerzo | Impacto |
|---|---|---|---|---|---|
| P1 | Autorización | CRUD de cuentas permite cualquier rol autenticado en loopback | `backend/routes/cuentas.js`, `backend/middleware/auth.js` | Bajo | Alto |
| P1 | Administración | Promoción a admin sin JWT ni límite de bootstrap | `backend/routes/auth.js`, `scripts/setup-local.ps1` | Medio | Alto |
| P1 | Autenticación | Login/registro sin rate-limit ni validación de tipo/longitud; errores internos expuestos | `backend/routes/auth.js` | Medio | Alto |
| P1 | Configuración | `/setup` acepta host/db poco validados y devuelve errores de Mongo; ruta sin JWT | `backend/routes/setup.js` | Medio | Alto |
| P1 | Publicación | Estáticos sirven `docs/` y `scripts/` desde la raíz | `backend/server.js` | Bajo | Alto |
| P1 | Secretos | `.gitignore` no excluye `.env.*` aparte de `.env` | `.gitignore` | Bajo | Alto |
| P2 | Streaming | Estado no recupera clave persistida en Mongo después de reiniciar | `backend/routes/stream.js` | Bajo | Alto |
| P2 | Streaming | Placeholder de clave duplica los cuatro puntos de máscara | `assets/js/panel.js`, `backend/routes/stream.js` | Bajo | Medio |
| P2 | Streaming | Sin estado accesible de carga/fallo del reproductor y errores visibles solo en consola | `streaming/index.html`, `assets/js/streaming.js` | Medio | Medio |
| P2 | Cuentas | Alias de Owncast, OBS y PlayStation producen faltantes falsos | `assets/js/cuentas.js` | Bajo | Medio |
| P2 | Cuentas | Categoría/URL no se persisten en Mongo; UI DELETE ausente | `assets/js/cuentas.js`, `backend/routes/cuentas.js`, `backend/models/Cuenta.js` | Medio | Medio |
| P2 | HUB | Colisión de tarjetas con logo a 900 × 400 px | `assets/css/hub.css` | Medio | Medio |
| P2 | Accesibilidad | Foco y tramo cian del logo con contraste insuficiente | `assets/css/hub.css` | Bajo | Medio |
| P2 | Seguridad | CORS global con origen comodín | `backend/server.js` | Bajo | Medio |
| P2 | Tokens | JWT accesible desde JavaScript en `localStorage`, sin revocación | `assets/js/admin-auth.js`, `assets/js/cuentas.js`, `assets/js/panel.js`, backend | Alto | Alto |
| P2 | Operación | `MONGO_URI_FALLBACK` falta en plantilla de entorno | `backend/server.js`, `.env.example` | Bajo | Medio |
| P2 | Scripts | Script de chequeo recomienda guardar clave “en panel.html”, contradiciendo el POST al backend | `scripts/check-streaming.ps1` | Bajo | Medio |
| P2 | Documentación | Arquitectura/auditoría contienen datos falsos sobre estado actual y auth | `ARQUITECTURA.md`, `docs/AUDITORIA.md` | Medio | Medio |
| P3 | HUB | CSS antiguo, media queries repetidas y variables sin uso | `assets/css/hub.css` | Medio | Bajo |
| P3 | Mantenibilidad | No hay suite, lint ni formato; `npm test` falla por placeholder | `package.json` | Medio | Medio |
| P3 | Navegación | Panel de streaming no está enlazado desde admin ni página pública | `admin/index.html`, `streaming/index.html` | Bajo | Bajo |
| P3 | Scripts | `setup-local.ps1` toma contraseña por parámetro e imprime JWT | `scripts/setup-local.ps1` | Bajo | Medio |

## 12. Checklist de verificación post-fixes

- [ ] Probar que cliente autenticado recibe 403 en GET/POST/DELETE de cuentas y que admin autorizado sí puede operar.
- [ ] Probar bootstrap de admin una sola vez y confirmar que no se puede volver a promover usuarios por una ruta abierta.
- [ ] Probar límites de login/registro, tipos erróneos, longitudes máximas y respuestas sin detalles internos.
- [ ] Probar `/setup` desde loopback/no-loopback, entradas inválidas y bloqueo posterior a configuración.
- [ ] Verificar que estáticos públicos no sirven `.env`, scripts operativos ni documentos internos.
- [ ] Guardar clave de streaming, reiniciar backend y confirmar `hasKey`/máscara sin exponer texto completo.
- [ ] Comprobar máscara visual única en el panel y que exportación/localStorage no guarden la clave.
- [ ] Simular Owncast lento/caído; confirmar estado de carga/error accesible y contrato HTTP documentado.
- [ ] Verificar chat claramente marcado como placeholder o integración real.
- [ ] Probar los diez servicios obligatorios con nombres por defecto y con registros existentes.
- [ ] Guardar cuenta personalizada, recargar y verificar categoría/URL/usuario/estado en MongoDB.
- [ ] Probar eliminación desde UI/API solo con admin.
- [ ] Medir HUB en 900 × 400, 900 × 600, 1280 × 720, 1440 × 900 y móvil; confirmar que no hay solapamientos ni overflow horizontal.
- [ ] Recorrer todas las páginas con teclado; revisar contraste de foco y texto del logo con herramienta WCAG.
- [ ] Activar `prefers-reduced-motion` y comprobar que el contenido aparece inmediatamente sin pulsos/ripple.
- [ ] Verificar login/logout, token vencido y rol cambiado desde el backend.
- [ ] Ejecutar pruebas automatizadas, lint y chequeo de configuración cuando existan scripts npm.
- [ ] Revisar documentación contra rutas y comportamiento actuales; comprobar que no contenga valores de secretos.

## 13. Anexos

- El análisis es estático y local; no se inició el backend, no se consultó MongoDB ni el despliegue de Owncast y no se inspeccionaron valores de `.env`.
- El HUB sí se abrió en navegador y se midieron cajas/overflow en los tamaños indicados en la sección 10.
- `docs/AUDITORIA.md` y `ARQUITECTURA.md` son material histórico que no refleja el estado de algunas protecciones ni la integración actual; no usarlos como evidencia primaria.
- Al inicio de este trabajo el árbol Git ya tenía cambios y archivos no rastreados ajenos a este informe. No se alteraron esos archivos; la única creación de esta tarea es `INFORME-ANALISIS.md`.
