# Sitio estático con Caddy y recolector PHP en segundo plano.
# recolector/ queda fuera de la carpeta pública: nunca se sirve por la web.
FROM alpine:3.22
RUN apk add --no-cache caddy ca-certificates tzdata \
    php84 php84-curl php84-zip php84-dom php84-simplexml php84-mbstring
WORKDIR /app
COPY recolector/config.php recolector/recolector.php recolector/
COPY Caddyfile iniciar.sh ./
COPY index.html app.js datos.js estilo.css favicon.png miniatura.jpg publico/
COPY vendor publico/vendor
RUN mkdir -p publico/data && caddy validate --config Caddyfile --adapter caddyfile
ENV PHP=php84
CMD ["sh", "/app/iniciar.sh"]
