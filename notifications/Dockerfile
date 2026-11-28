FROM node:22-alpine
WORKDIR /app/notifications
ARG APP_PORT=3003
ENV NODE_ENV=production PORT=${APP_PORT} DATA_DIR=/app/data
COPY notifications/package*.json ./
RUN npm ci --omit=dev && mkdir -p /app/data && chown node:node /app/data
COPY shared/ /app/shared/
COPY notifications/*.js ./
COPY seed/notifications.json ./notifications.json
USER node
EXPOSE ${APP_PORT}
HEALTHCHECK --interval=15s --timeout=4s --start-period=5s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "app.js"]
