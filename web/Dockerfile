# The web app as static files behind nginx. Build from the top of the
# repository, as it shares code with the extension:
#
#   docker build -f web/Dockerfile -t memex-web .
#   docker run -p 3000:80 -e MEMEX_SUPABASE_URL=https://your-supabase.example.com \
#       -e MEMEX_SUPABASE_KEY=your-publishable-key memex-web
#
# Which Supabase to show is set when it runs, so one image serves any of them

FROM node:22-bookworm AS build
WORKDIR /app
COPY package.json package-lock.json ./
# Some packages still ask for older React than this repository has
RUN npm ci --legacy-peer-deps
COPY . .
RUN npm run web:build

FROM nginx:1.28-alpine
COPY web/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/tmp/web /usr/share/nginx/html
# Only these are filled in, leaving nginx's own $variables alone
ENV NGINX_ENVSUBST_FILTER=^MEMEX_
# Stops at once, saying why, rather than serving an app which cannot connect
RUN printf '%s\n' '#!/bin/sh' \
        ': "${MEMEX_SUPABASE_URL:?is not set}"' \
        ': "${MEMEX_SUPABASE_KEY:?is not set}"' \
        > /docker-entrypoint.d/10-require-settings.sh \
    && chmod +x /docker-entrypoint.d/10-require-settings.sh
