# Build the static site with Node, then serve it with nginx, which also forwards the API paths to the BFF.
FROM node:24-alpine AS build
WORKDIR /app

# Dependencies first so this layer is cached until package-lock.json changes.
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

FROM nginx:1.29-alpine AS runtime
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
