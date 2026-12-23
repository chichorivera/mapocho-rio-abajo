# Río Abajo

**Monitor Mapocho**

Sitio en HTML, CSS y JS sin compilación. El recolector es un solo archivo PHP.

## Ver en tu computador
    php -S localhost:8000
Luego abre http://localhost:8000. No abras index.html con doble clic: OpenStreetMap puede bloquear el mapa.

## Publicar
1. Sube toda la carpeta a tu hosting (PHP 8.0 o superior con curl, zip, dom y simplexml).
2. Si quieres alertas por correo o Telegram, copia `recolector/config.local.ejemplo.php` como `recolector/config.local.php` y complétalo. Git lo ignora: súbelo a mano al hosting.
3. Agrega en cron:
    `*/5 * * * * php /ruta/al/sitio/recolector/recolector.php >> /ruta/privada/monitor.log 2>&1`
4. Ejecuta una vez `php recolector/recolector.php --todo` y revisa que aparezcan archivos en `data/`.

En Nginx o Netlify no se aplica `recolector/.htaccess`: deja esa carpeta fuera del directorio público, porque config.local.php puede tener tu token.

## Qué se actualiza
| Dato | Fuente | Cada |
|---|---|---|
| Prensa | RSS de Google News (Chile, Argentina, España, Reino Unido, Brasil) | 5 min |
| Estación Los Almendros | Minería Transparente, con datos DGA (CC BY 4.0) | 60 min; la fuente se renueva cerca de una vez al día |
| Manganeso y cobre | CSV de Minería Transparente con reportes a la SMA | 60 min |
| Expediente MP-016-2026 | SNIFA, SMA | 60 min |

La DGA pide un reCAPTCHA para entregar la tabla de la estación. El recolector no la consulta. Para tener datos cada 30 minutos hay que pedir acceso automático a la DGA.

## Antes de publicar
- El CSV de metales no declara licencia. Avisa a Minería Transparente o extrae los datos desde SNIFA.
- El RSS de Google News es para uso personal y no comercial.
- Los mapas de OpenStreetMap sirven para poco tráfico. Con muchas visitas, contrata un proveedor de teselas.
- Hechos, recomendaciones y titulares iniciales están en `datos.js`. Hay que actualizarlos a mano.
- Hay causas en curso. Pide una revisión legal de los textos.
