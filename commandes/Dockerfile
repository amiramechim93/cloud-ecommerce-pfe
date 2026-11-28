FROM node:22-alpine AS web
WORKDIR /build
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM node:22-alpine
WORKDIR /app/commandes
ENV NODE_ENV=production PORT=3002 DATA_DIR=/app/data
COPY commandes/package*.json ./
RUN npm ci --omit=dev && mkdir -p /app/data && chown node:node /app/data
COPY shared/ /app/shared/
COPY commandes/*.js ./
COPY seed/orders.json ./orders.json
COPY --from=web /build/dist /app/frontend/dist
USER node
EXPOSE 3002
HEALTHCHECK --interval=15s --timeout=4s --start-period=5s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "app.js"]
