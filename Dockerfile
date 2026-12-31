FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8080 DATA_DIR=/app/data A3CFCN_PC_MODE=relay
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && mkdir /app/data && chown node:node /app/data
COPY server.js ./
COPY studio ./studio
COPY public ./public
COPY storefront ./storefront
USER node
VOLUME ["/app/data"]
EXPOSE 8080
CMD ["node", "server.js"]
