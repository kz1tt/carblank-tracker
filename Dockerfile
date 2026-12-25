FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
EXPOSE 3040
ENV PORT=3040
CMD ["node", "server.js"]
