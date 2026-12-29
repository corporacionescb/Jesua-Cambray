# Seguridad — Sesión 1

## Cambios realizados

- `backend/routes/cuentas.js`
  - Sustituido el middleware global `requireAuth` por `requireAdmin`, manteniendo `localhostOnly`.
- `backend/routes/auth.js`
  - Añadida validación del header `X-Bootstrap-Token` con `crypto.timingSafeEqual`; el bootstrap responde 503 cuando está deshabilitado y 403 si el token no coincide.
  - Añadidos limitadores separados para login (10 intentos/15 min) y registro (5 registros/60 min).
  - Añadidas validaciones de tipos, formato y longitudes de los datos de registro/login.
  - Sanitizadas respuestas 500 para no incluir detalles internos.
- `.env.example`
  - Añadidas las plantillas `BOOTSTRAP_TOKEN` y `CORS_ORIGINS`, ambas sin valores sensibles.
- `package.json` y `package-lock.json`
  - Añadida la dependencia `express-rate-limit`.
- `backend/routes/setup.js`
  - Validación de `user`, contraseña, host y nombre de base de datos.
  - Errores de conexión MongoDB devuelven un mensaje genérico.
- `backend/server.js`
  - Reemplazado el estático de la raíz por una allowlist de assets y páginas.
  - Añadida allowlist CORS configurable; sin `Origin` la petición continúa sin cabecera CORS.
  - El log de DNS ya no imprime el contenido de `DNS_SERVERS`.
- `.gitignore`
  - Añadida regla `.env.*` y excepción `!.env.example`; se conservó la regla `.env` existente.
- `SECURITY-SESION-1.md`
  - Creado este documento de cierre.
- `.env` no fue modificado.

## Verificación

Las pruebas HTTP se hicieron contra un servidor local de prueba y una URI Mongo inválida apuntando a loopback. Las verificaciones de operaciones que requerirían escrituras en Mongo se hicieron con stubs de modelo.

### Paso 1 — Autorización en `/api/cuentas`

```powershell
curl.exe -i -H "Authorization: Bearer JWT_DE_USUARIO_NO_ADMIN" http://localhost:3000/api/cuentas
curl.exe -i -H "Authorization: Bearer JWT_DE_ADMIN" http://localhost:3000/api/cuentas
```

Esperado: 403 para el usuario no-admin y 200 para admin. Verificado en prueba aislada con modelos stub: no-admin 403, admin 200. No se consultó MongoDB real.

### Paso 2 — Bootstrap de administrador

```powershell
curl.exe -i -X POST http://localhost:3000/api/auth/make-admin `
  -H "Content-Type: application/json" `
  -H "X-Bootstrap-Token: TOKEN_DE_PRUEBA" `
  -d '{"email":"admin@example.test"}'
```

Esperado: sin header/token incorrecto 403; sin bootstrap configurado 503; token correcto 200. Se verificaron 403, 503 y 200 con stub de usuario. La ruta sigue limitada por `localhostOnly`; no se probó desde una IP remota.

### Paso 3 — Rate-limit

```powershell
1..11 | ForEach-Object {
  curl.exe -sS -o NUL -w "%{http_code}`n" -X POST http://localhost:3000/api/auth/login `
    -H "Content-Type: application/json" -d '{"email":123,"password":"x"}'
}
1..6 | ForEach-Object {
  curl.exe -sS -o NUL -w "%{http_code}`n" -X POST http://localhost:3000/api/auth/register `
    -H "Content-Type: application/json" -d '{}'
}
```

Esperado: el intento 11 de login y el registro 6 devuelven 429. Verificado en la instancia local aislada.

### Paso 4 — Validación y errores de auth

```powershell
curl.exe -i -X POST http://localhost:3000/api/auth/register `
  -H "Content-Type: application/json" -d '{"name":"Test","email":"no-es-email","password":"password-ok"}'
curl.exe -i -X POST http://localhost:3000/api/auth/register `
  -H "Content-Type: application/json" -d '{"name":"Test","email":"test@example.test","password":"12345"}'
```

Esperado: ambos 400; también se verificó nombre de 200 caracteres y login con email no-string. Fallos internos simulados de registro/login respondieron 500 genérico sin incluir el detalle simulado.

### Paso 5 — Validación y errores de `/setup`

```powershell
curl.exe -i -X POST http://localhost:3000/setup `
  -H "Content-Type: application/json" -d '{"user":"test","pass":"testpass","host":"mal host","db":"safe"}'
curl.exe -i -X POST http://localhost:3000/setup `
  -H "Content-Type: application/json" -d '{"user":"test","pass":"testpass","host":"example.mongodb.net","db":"db;drop"}'
```

Esperado: ambos 400. Se verificó también un fallo de conexión simulado: 500 con mensaje genérico y sin detalle interno. No se probaron credenciales contra Atlas.

### Paso 6 — Allowlist de estáticos

```powershell
curl.exe -I http://localhost:3000/
curl.exe -I http://localhost:3000/assets/css/hub.css
curl.exe -I http://localhost:3000/streaming/index.html
curl.exe -I http://localhost:3000/admin/login.html
curl.exe -I http://localhost:3000/docs/AUDITORIA.md
curl.exe -I http://localhost:3000/scripts/setup-local.ps1
curl.exe -I http://localhost:3000/package.json
```

Esperado y verificado: HUB/assets/streaming/login 200; documentación, scripts y manifiesto 404. La página `admin/cuentas.html` respondió 200 desde loopback, conservando su protección local.

### Paso 7 — CORS

```powershell
curl.exe -i -H "Origin: http://localhost:3000" http://localhost:3000/api/health
curl.exe -i -H "Origin: http://evil.example" http://localhost:3000/api/health
```

Esperado y verificado: el origen permitido recibe `Access-Control-Allow-Origin`; el origen externo no recibe esa cabecera. La solicitud externa termina con error HTTP por el callback configurado, según el cambio solicitado.

### Paso 8 — `.gitignore`

```powershell
git check-ignore -v .env
git check-ignore -v .env.local
git check-ignore -v .env.example
```

Verificado: `.env` y `.env.local` quedan ignorados; `.env.example` no queda ignorado.

### Comprobaciones generales

```powershell
node --check backend\routes\auth.js
node --check backend\routes\cuentas.js
node --check backend\routes\setup.js
node --check backend\server.js
npm ls express-rate-limit --depth=0
```

Las comprobaciones de sintaxis y manifiestos JSON pasaron. `npm install express-rate-limit` terminó con 0 vulnerabilidades reportadas. No se ejecutó `npm test` porque el script existente es un placeholder que termina con error.
Durante la primera ejecución local, el log de arranque existente imprimió la configuración DNS; se reemplazó por un mensaje genérico. El valor no se reproduce en este documento.

## Riesgos residuales

- El JWT continúa en `localStorage`; el riesgo ante XSS permanece.
- No hay CSP configurada ni pruebas automatizadas permanentes en el repositorio.
- Las claves ya almacenadas en MongoDB siguen requiriendo rotación según la política operativa; no se rotó ninguna clave durante esta sesión.
- `BOOTSTRAP_TOKEN` no se invalida automáticamente después de promover: debe eliminarse del `.env` después del primer uso, tal como indica la plantilla.
- `express-rate-limit` usa almacenamiento en memoria: los contadores se reinician al reiniciar el proceso y no se comparten entre múltiples instancias.
- En producción hay que configurar `CORS_ORIGINS` con el origen real de la web; sin esa variable el default solo permite localhost.
- La promoción correcta y la lectura admin de cuentas se probaron con stubs, no con MongoDB real. Tampoco se verificó el rechazo desde una IP remota.
- El servidor de prueba evitó MongoDB real; no se validó persistencia ni configuración de Railway.

## Próximos pasos

- **Sesión 2 — Streaming:** revisar persistencia/lectura de clave, estado de Owncast y UX del iframe sin exponer claves.
- **Sesión 3 — HUB:** corregir contraste del foco/logo y solapamiento en viewports bajos.
- **Sesión 4 — Documentación:** actualizar `ARQUITECTURA.md` y `docs/AUDITORIA.md` para reflejar el estado real.
