# syntax=docker/dockerfile:1
FROM nginx:1.27-alpine

# Custom server config (gzip, caching, security headers)
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Static site files
COPY *.html *.css *.js /usr/share/nginx/html/
COPY assets/ /usr/share/nginx/html/assets/
COPY lab/ /usr/share/nginx/html/lab/

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s --retries=3 \
  CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
