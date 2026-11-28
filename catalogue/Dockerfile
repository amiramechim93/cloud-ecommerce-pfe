FROM node:22-alpine
WORKDIR /app/catalogue
ARG APP_PORT=3001
ENV NODE_ENV=production PORT=${APP_PORT} DATA_DIR=/app/data
COPY catalogue/package*.json ./
RUN npm ci --omit=dev && mkdir -p /app/data && chown node:node /app/data
COPY shared/ /app/shared/
COPY catalogue/*.js ./
COPY seed/products.json /app/seed/products.json
USER node
EXPOSE ${APP_PORT}
HEALTHCHECK --interval=15s --timeout=4s --start-period=5s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "app.js"]
