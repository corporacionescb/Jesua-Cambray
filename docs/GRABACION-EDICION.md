# Grabación y edición de clips de PS5

Este flujo conserva una grabación original y luego prepara una versión vertical para Reels, Shorts y TikTok. Puedes grabar directamente en la PS5 o capturar la señal de la consola con OBS.

## 1. Grabar en PS5 y copiar a la computadora

1. Conecta una unidad USB formateada como **exFAT** o **FAT32**. Haz una copia de seguridad antes de formatearla, ya que el formateo borra sus datos. Se recomienda exFAT para clips grandes; FAT32 limita cada archivo a 4 GB.
2. Durante la partida, presiona el botón **Create** del control DualSense y selecciona **Iniciar nueva grabación**. La PS5 permite grabar hasta una hora; al terminar, presiona **Create** y selecciona **Detener grabación**. Consulta la [guía oficial de capturas de PS5](https://www.playstation.com/es-mx/support/games/capture-ps5-gameplay-screenshots/).
3. Abre **Galería multimedia**, selecciona el videoclip y elige **… Más → Copiar en la unidad USB**. La [guía oficial de Galería multimedia](https://www.playstation.com/es-mx/support/games/ps5-media-gallery-view-screenshots/) describe esta opción.
4. Conecta la unidad USB a la computadora y copia el archivo original a `C:\Corporaciones CB\streaming\grabaciones\`. Si la carpeta no existe, créala. Organiza los archivos con nombres descriptivos, por ejemplo `2026-12-26-juego-momento.mp4`.

## 2. Grabar localmente con OBS

1. En OBS, abre **Ajustes → Salida** y usa el modo **Simple** para configurar fácilmente la calidad de grabación.
2. Establece la ruta `C:\Corporaciones CB\streaming\grabaciones\` y selecciona **Alta calidad, tamaño de archivo medio** como punto de partida. Si necesitas más detalle y tienes espacio suficiente, usa una calidad superior; revisa cuánto almacenamiento consume una prueba antes de grabar sesiones largas.
3. Como formato, prefiere **MKV**: si OBS o la computadora se cierran inesperadamente, es menos probable que se pierda todo el archivo. Si necesitas MP4, termina la grabación y usa **Archivo → Remultiplexar grabaciones** para convertir el MKV a MP4 sin volver a codificarlo. También puedes grabar directamente en **MP4**, teniendo presente el mayor riesgo de que el archivo se dañe si la grabación se interrumpe.
4. Añade la captura de la PS5 como fuente de video en OBS, inicia **Iniciar grabación** y comprueba el archivo resultante antes de una sesión extensa.

## 3. Editar en OpenShot u OpenCut

1. Abre OpenShot u OpenCut, crea un proyecto vertical de **1080 × 1920** (relación **9:16**) y configura la frecuencia de cuadros para que coincida con la grabación, normalmente 30 fps. Si no hay un perfil vertical disponible, crea uno personalizado.
2. Importa el archivo original desde `streaming/grabaciones/` y colócalo en la línea de tiempo.
3. Recorta el inicio y el final para quitar pausas y conserva solo el momento que quieres compartir. Para encuadrar el video horizontal en vertical, ajusta el recorte, la escala y la posición; revisa que los elementos importantes del juego no queden fuera del cuadro.
4. Si el recorte vertical elimina información importante, usa un fondo ampliado o desenfocado detrás del video para completar el lienzo, en lugar de cortar la acción principal.
5. Exporta en **MP4 (H.264)** con resolución **1080 × 1920** y la frecuencia de cuadros elegida. Reproduce el archivo exportado y confirma que la imagen, el audio y el encuadre se vean correctamente antes de subirlo.

## 4. Flujo recomendado

1. **Grabar:** captura la partida en PS5 o mediante OBS.
2. **Copiar:** guarda el original de PS5 en `streaming/grabaciones/`; las grabaciones de OBS ya pueden guardarse directamente en esa carpeta.
3. **Editar:** importa el original en OpenShot u OpenCut, recorta y ajusta el encuadre vertical.
4. **Exportar:** genera y revisa el archivo final en 1080 × 1920.
5. **Subir:** publica el clip revisado en Reels, Shorts o TikTok. Conserva el original para futuras ediciones.
