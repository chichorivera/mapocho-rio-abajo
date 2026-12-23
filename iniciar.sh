#!/bin/sh
# El recolector corre cada 5 minutos; si falla, el sitio sigue en línea.
(
  while true; do
    "$PHP" /app/recolector/recolector.php --salida=/app/publico/data || echo "recolector: terminó con error"
    sleep 300
  done
) &
exec caddy run --config /app/Caddyfile --adapter caddyfile
