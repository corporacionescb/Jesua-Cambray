# Emisión simultánea con OBS Studio y obs-multi-rtmp

Esta guía configura OBS para enviar una transmisión a Owncast, YouTube y Twitch. Sustituye los valores entre `< >` por los datos de cada servicio. Mantén privadas todas las claves de transmisión: no las publiques ni las agregues al repositorio.

## 1. Instalar obs-multi-rtmp

1. En OBS, abre **Ayuda → Acerca de** y anota la versión instalada.
2. Descarga el complemento desde las [versiones oficiales de obs-multi-rtmp en GitHub](https://github.com/sorayuki/obs-multi-rtmp/releases). Consulta también la [guía oficial de instalación](https://sorayuki.github.io/obs-multi-rtmp/).
3. Elige una versión compatible con tu versión de OBS y tu sistema. En Windows convencional, descarga el instalador `windows-x64-Installer` correspondiente; cierra OBS antes de ejecutarlo y conserva la ruta de instalación predeterminada. Para una instalación portátil, utiliza el paquete ZIP y sigue las instrucciones oficiales para esa modalidad.
4. Abre OBS de nuevo y comprueba que aparezca el dock de salidas múltiples. Si no aparece, revisa la compatibilidad indicada en la versión descargada y las instrucciones oficiales.

## 2. Configurar los tres destinos

1. En el dock del complemento, agrega un destino para cada plataforma y completa por separado los campos **Servidor** y **Clave de transmisión**.
2. Configura Owncast:
   - **Servidor:** `rtmp://<HOST>:<PORT>/live`
   - **Clave:** la clave de transmisión de Owncast (`STREAM_KEY`)
   - En Railway, habilita un **TCP Proxy** hacia el puerto RTMP interno de Owncast (normalmente `1935`). Usa el dominio y el puerto público que Railway asigne; no uses el dominio HTTPS de la aplicación ni supongas que el puerto público es `1935`. Consulta la [documentación oficial del TCP Proxy de Railway](https://docs.railway.com/networking/tcp-proxy).
3. Configura YouTube:
   - **Servidor:** `rtmp://a.rtmp.youtube.com/live2`
   - **Clave:** la clave generada para la transmisión en YouTube Studio.
4. Configura Twitch:
   - **Servidor:** `rtmp://live.twitch.tv/app`
   - **Clave:** la clave de transmisión de Twitch.
5. Guarda los destinos. No reutilices una clave entre plataformas; cada servicio requiere su propia clave.

## 3. Elegir bitrate y encoder

1. Mide la **subida sostenida** de la conexión durante una transmisión de prueba. No calcules con el máximo teórico del plan o un pico breve de una prueba de velocidad.
2. Como punto de partida para **1080p a 30 fps**, configura aproximadamente **4500 kbps de video por destino**, con H.264, CBR y un intervalo de fotograma clave de 2 segundos. Para audio, usa AAC a unos 160 kbps por destino.
3. Considera estos valores como una guía y ajústalos a la subida sostenida disponible:

   | Subida sostenida disponible | Video aproximado por destino | Orientación |
   |---|---:|---|
   | 18–20 Mbps o más | 4500 kbps | 1080p30 |
   | 14–18 Mbps | 3500 kbps | 720p30 o reducir complejidad |
   | 10–14 Mbps | 2200–2800 kbps | 720p30 y vigilar estabilidad |
   | Menos de 10 Mbps | Reducir más o quitar destinos | No recomendado para 1080p30 en tres destinos |

4. Si hay un encoder de hardware compatible (NVENC, AMF o Quick Sync), puede reducir la carga del CPU. Vigila también el uso de GPU y los fotogramas perdidos: varios destinos pueden aumentar la carga de codificación. Usa x264 solo si el CPU tiene margen suficiente.

## 4. Calcular el ancho de banda para tres destinos

1. Cada destino requiere su propia subida. Con 4500 kbps de video y 160 kbps de audio, el cálculo aproximado es:

   `3 × (4500 + 160) = 13 980 kbps`, es decir, cerca de **14 Mbps** antes de contar la sobrecarga de red.

2. Reserva al menos un 20–30 % para la sobrecarga y las variaciones de la conexión. Para ese ajuste, procura disponer de **18–20 Mbps de subida sostenida** antes de emitir a 1080p30 en los tres destinos.
3. Si OBS muestra fotogramas perdidos o alguno de los servicios recibe una señal inestable, baja el bitrate de video de todos los destinos o desactiva los que no sean prioritarios. Tres destinos a 4500 kbps **no** consumen 4500 kbps en total: consumen aproximadamente tres veces esa cantidad, más el audio y la sobrecarga.

## 5. Verificar cada destino

1. Para aislar errores, inicia primero un destino y confirma la señal antes de iniciar los otros dos.
2. En Owncast, revisa el panel de administración y la página pública para confirmar que el canal aparece en vivo y reproduce video y audio.
3. En YouTube Studio, abre la sala de control de la emisión y verifica que la vista previa indique que está recibiendo señal. Para pruebas, configura la visibilidad como privada o no listada.
4. En el panel de creador de Twitch, comprueba que el administrador de la transmisión indique que recibe señal y muestre la vista previa.
5. Cuando cada plataforma funcione por separado, inicia los tres destinos. Revisa el estado de cada salida en el dock del complemento y **Ver → Estadísticas** en OBS; comprueba que no aumenten los fotogramas perdidos ni haya errores de conexión.

## 6. Solución rápida de problemas

1. Si Owncast no recibe señal desde Railway, verifica que el TCP Proxy apunte al puerto RTMP interno correcto y que en OBS uses exactamente el dominio y el puerto público asignados.
2. Si una plataforma rechaza la conexión, vuelve a copiar su servidor y clave desde el panel oficial de esa plataforma; revisa que no se hayan agregado espacios al copiar.
3. Si la conexión se satura al iniciar los tres destinos, reduce el bitrate por destino y repite la prueba. Conserva suficiente margen de subida para otros dispositivos y servicios de la red.
