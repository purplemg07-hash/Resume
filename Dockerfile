FROM node:18-alpine

WORKDIR /app

# 시스템 패키지 설치 (pdfmake 의존성)
RUN apk add --no-cache \
    python3 \
    make \
    g++ \
    fontconfig \
    musl

# 폰트 설정
RUN fc-cache -f -v

# package.json과 tsconfig.json 복사
COPY package*.json tsconfig.json ./

# 의존성 설치
RUN npm install

# 소스 코드 복사
COPY src/ ./src/

# TypeScript 빌드
RUN npm run build

# 데이터 디렉토리 생성
RUN mkdir -p /app/fonts /app/data/resume

EXPOSE 3002

CMD ["node", "dist/server.js"]
