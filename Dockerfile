# Container web: Vue hasil build + back-end PHP dalam satu Apache.
# Hanya hasil build Vue yang masuk ke web.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY index.html vite.config.js ./
COPY public/ public/
COPY src/ src/
COPY backend/aturan.json backend/
# Di Docker sumber data selalu back-end PHP; .env lokal tidak ikut (lihat .dockerignore).
# Client ID Google (publik) datang lewat ARG dari docker-compose.yml; kosong = tombol Google tidak muncul.
ARG VITE_TURNSTILE_SITE_KEY=""
ARG VITE_GOOGLE_CLIENT_ID=""
RUN VITE_DATA_SOURCE=php VITE_GOOGLE_CLIENT_ID="$VITE_GOOGLE_CLIENT_ID" npm run build

FROM php:8.3-apache AS runtime
RUN docker-php-ext-install pdo_mysql && a2enmod headers
# Setelan produksi: galat PHP masuk log, tidak tercetak ke balasan JSON
RUN mv "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini" \
    && printf '%s\n' 'expose_php=Off' 'file_uploads=Off' > "$PHP_INI_DIR/conf.d/fokusbareng.ini"

# PHP CLI perlu SIGTERM, sedangkan Apache memakai SIGWINCH.
FROM runtime AS email
RUN docker-php-ext-install pcntl
COPY backend/lib /var/www/backend/lib
COPY backend/config.php /var/www/backend/
STOPSIGNAL SIGTERM
CMD ["php", "/var/www/backend/lib/kirim-reset.php"]

FROM runtime AS web
# Awalan zz-: dimuat setelah security.conf bawaan Debian, supaya ServerTokens Prod menang
COPY docker/apache.conf /etc/apache2/conf-enabled/zz-fokusbareng.conf
COPY --from=build /app/dist/ /var/www/html/
COPY backend/api /var/www/backend/api
COPY backend/lib /var/www/backend/lib
COPY backend/config.php backend/aturan.json /var/www/backend/
# Berkas dari laptop bisa berizin 600; Apache (www-data) harus bisa membacanya
RUN chmod -R a+rX /var/www/backend /var/www/html
