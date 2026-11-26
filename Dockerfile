FROM node:26-alpine AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN CYPRESS_INSTALL_BINARY=0 npm ci

COPY . .
RUN npm run build:prod

FROM nginxinc/nginx-unprivileged:1.30-alpine

COPY nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/ /usr/share/nginx/html/

EXPOSE 8080
