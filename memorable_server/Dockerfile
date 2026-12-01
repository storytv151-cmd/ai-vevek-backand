FROM node:20
WORKDIR /app

COPY ./package.json ./
RUN npm install

COPY ./ ./

ENV GOOGLE_APPLICATION_CREDENTIALS="/app/credentials/<credentials-name>.json"

RUN npm run build

CMD ["node", "dist/server.js"]