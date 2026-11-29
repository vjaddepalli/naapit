FROM node:24-alpine AS build

WORKDIR /workspace
COPY frontend/package.json frontend/package-lock.json ./frontend/
WORKDIR /workspace/frontend
RUN npm ci

WORKDIR /workspace
COPY frontend/ ./frontend/
COPY shared/ ./shared/
WORKDIR /workspace/frontend
RUN npm run build

FROM nginx:stable-alpine
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /workspace/frontend/dist/ /usr/share/nginx/html/

EXPOSE 80
