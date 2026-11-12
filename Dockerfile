FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production
# Hyperlift's default port. Change it in Hyperlift > Environment variables if needed.
ENV PORT=8080

COPY server.js ./
COPY public ./public

USER node
CMD ["node", "server.js"]
