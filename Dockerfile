FROM node:18-alpine

# Install Sharp dependencies
RUN apk add --no-cache \
    libc6-compat \
    vips-dev

WORKDIR /app

COPY package*.json ./
RUN npm install --legacy-peer-deps

COPY . .
RUN npm run build

# Create storage directory
RUN mkdir -p /app/storage

EXPOSE 3006

CMD ["npm", "run", "start:prod"]