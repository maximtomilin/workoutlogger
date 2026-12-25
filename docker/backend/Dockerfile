# The API. Node.js runs the TypeScript files directly, so there is no build step.
# Build it from the top folder of the repository.
FROM node:24-slim
LABEL org.opencontainers.image.source=https://github.com/maximtomilin/workoutlogger
ENV NODE_ENV=production HOST=0.0.0.0
WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev
COPY supabase/migrations ../supabase/migrations
COPY server/migrations migrations
COPY server/src src
USER node
EXPOSE 3000
CMD ["node", "src/main.ts"]
