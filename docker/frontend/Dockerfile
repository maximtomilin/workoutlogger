# The web app: built with Expo, then served by nginx, which passes /api on to the backend.
# Build it from the top folder of the repository.
FROM node:24-slim AS build
WORKDIR /app
# Cypress would download a whole browser
ENV CI=1 CYPRESS_INSTALL_BINARY=0 EXPO_NO_TELEMETRY=1
COPY package.json package-lock.json ./
RUN npm ci
COPY app.json babel.config.js metro.config.js tsconfig.json ./
COPY app app
COPY assets assets
COPY public public
COPY src src
RUN npx expo export --platform web --output-dir dist
# The page for a changing address, such as exercise/[id].html, gets one name that nginx can look for
RUN find dist -name '\[*\].html' -execdir mv {} _any.html ';'

FROM nginxinc/nginx-unprivileged:stable-alpine
LABEL org.opencontainers.image.source=https://github.com/maximtomilin/workoutlogger
COPY docker/frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
