FROM node:22-alpine

WORKDIR /app

# Copier le serveur, les clients web et les illustrations légères
COPY 03-web ./03-web
COPY assets/web ./assets/web

WORKDIR /app/03-web/serveur

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000

CMD ["node", "server.js"]
