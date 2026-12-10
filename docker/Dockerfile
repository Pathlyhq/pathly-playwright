# Light image: the official Playwright image plus the Pathly reporter.
# It runs the user's own Playwright tests; it contains no monitoring engine.
ARG PLAYWRIGHT_VERSION=1.65.2

FROM node:22-bookworm-slim AS build
WORKDIR /src
COPY package.json package-lock.json tsconfig.json tsconfig.build.json ./
RUN npm ci --no-audit --fund=false --ignore-scripts
COPY src ./src
RUN npm run build

FROM mcr.microsoft.com/playwright:v${PLAYWRIGHT_VERSION}-noble
LABEL org.opencontainers.image.title="pathly-playwright" \
      org.opencontainers.image.description="Run your Playwright checkout tests with the Pathly reporter" \
      org.opencontainers.image.url="https://pathlyhq.com" \
      org.opencontainers.image.source="https://github.com/Pathlyhq/pathly-playwright" \
      org.opencontainers.image.licenses="MIT"
WORKDIR /opt/pathly
COPY --from=build /src/dist ./dist
COPY package.json LICENSE ./
COPY docker/entrypoint.sh /usr/local/bin/pathly-playwright
RUN chmod 0755 /usr/local/bin/pathly-playwright
WORKDIR /work
ENTRYPOINT ["pathly-playwright"]
