# 설치 가이드 - Resume Optimizer Service

## 설치 전 준비사항

### 1. 하드웨어 요구사항
- **Hetzner 서버** (독일 위치)
- 인터넷 연결

### 2. 소프트웨어 요구사항
- **호스트 서버**: Ubuntu 22.04 LTS 이상
- **Docker**: 24.0 이상
- **Docker Compose**: v2.20 이상
- **Caddy**: v2.7 이상 (이미 설치되어 있음)

### 3. 네트워크 요구사항
- 도메인: `resumeoptimizer.purplemg.cc`
- DNS 설정 완료
- SSL 인증서 (Caddy가 자동으로 처리)

### 4. 사전 준비물
- **DeepSeek API 키**: https://platform.deepseek.com/
- **ATS API**: Resume Matcher 서비스 (포트 8003)

---

## 단계별 설치

### 1단계: 프로젝트 디렉토리 준비

```bash
# 프로젝트 디렉토리 생성
mkdir -p /root/Resume
cd /root/Resume

# 필요한 디렉토리 생성
mkdir -p src/{clients,services,utils} data/resume fonts config scripts
```

### 2단계: 프로젝트 파일 복사

Research의 `/root/Reference/resume-optimizer-service/`에서 필요한 파일들을 복사하거나, 새로 생성합니다.

### 3단계: 환경 변수 설정

```bash
# .env 파일 생성
cat > /root/Resume/.env << 'EOF'
DEEPSEEK_API_KEY=sk-be783dc9d59648128e8202b02ed039e4
DEEPSEEK_MODEL=deepseek-chat
PORT=3002
ATS_API_URL=http://host.docker.internal:8003
BASE_RESUME_PATH=/app/data/base-resume.txt
OUTPUT_RESUME_DIR=/app/data/resume
EOF

# 권한 설정
chmod 600 /root/Resume/.env
```

### 4단계: 폰트 파일 준비

```bash
# Times New Roman 폰트 다운로드
# (저작권 주의: 개인 사용 가능한 폰트 사용)

# 또는 기존 폰트 복사
cp /root/Reference/resume-optimizer-service/fonts/times-new-roman.ttf /root/Resume/fonts/
```

### 5단계: Docker 설정

#### Dockerfile 생성
```dockerfile
# /root/Resume/Dockerfile
FROM node:18-alpine

WORKDIR /app

# 시스템 패키지 설치
RUN apk add --no-cache \
    python3 \
    make \
    g++

# 의존성 설치
COPY package*.json ./
RUN npm install --production

# 소스 코드 복사
COPY . .

# 폰트 디렉토리 확인
RUN mkdir -p /app/fonts /app/data/resume

EXPOSE 3002

CMD ["node", "dist/server.js"]
```

#### docker-compose.yml.template
```yaml
# /root/Resume/config/docker-compose.yml.template
version: '3.8'

services:
  resume-optimizer:
    build:
      context: .
      dockerfile: Dockerfile
    container_name: resume-optimizer
    ports:
      - "3002:3002"
    environment:
      - PORT=3002
      - ATS_API_URL=${ATS_API_URL:-http://host.docker.internal:8003}
      - DEEPSEEK_API_KEY=${DEEPSEEK_API_KEY}
      - DEEPSEEK_MODEL=${DEEPSEEK_MODEL:-deepseek-chat}
      - BASE_RESUME_PATH=/app/data/base-resume.txt
      - OUTPUT_RESUME_DIR=/app/data/resume
    volumes:
      - ./data:/app/data
      - ./fonts:/app/fonts
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "wget", "--spider", "-q", "http://localhost:3002/health"]
      interval: 30s
      timeout: 10s
      retries: 3
      start_period: 40s
```

### 6단계: Caddy 설정 확인

```bash
# Caddyfile에 이미 설정되어 있는지 확인
grep -A2 "resumeoptimizer" /root/Caddy/Caddyfile
```

없다면 추가:
```bash
# Caddyfile에 추가
cat >> /root/Caddy/Caddyfile << 'EOF'

resumeoptimizer.purplemg.cc {
    reverse_proxy 127.0.0.1:3002
}
EOF

# Caddy 리로드
cd /root/Caddy && caddy reload --config Caddyfile
```

### 7단계: 빌드 및 실행

```bash
cd /root/Resume

# 템플릿에서 docker-compose.yml 생성
cp config/docker-compose.yml.template docker-compose.yml

# 컨테이너 빌드
docker-compose build

# 컨테이너 실행
docker-compose up -d
```

---

## 설치 후 검증

### 1. 컨테이너 상태 확인
```bash
docker-compose ps
# 상태: Up,Healthy 확인
```

### 2. 로그 확인
```bash
docker-compose logs -f
# 에러 없는지 확인
```

### 3. 헬스체크
```bash
curl https://resumeoptimizer.purplemg.cc/health
# {"status":"ok", ...} 반환 확인
```

### 4. API 테스트

**이력서 점수 측정:**
```bash
curl -X POST https://resumeoptimizer.purplemg.cc/score-resume \
  -H "Content-Type: application/json" \
  -d '{
    "resume": "John Doe\nSoftware Engineer\n5 years experience in Python",
    "jobDescription": "Looking for Python developer with 3+ years experience"
  }'
```

**PDF 생성:**
```bash
curl -X POST https://resumeoptimizer.purplemg.cc/generate-pdf \
  -H "Content-Type: application/json" \
  -d '{
    "resume": "John Doe\nSoftware Engineer\nEmail: john@example.com",
    "companyName": "Google"
  }'
```

### 5. PDF 파일 확인
```bash
ls -la /root/Easy_Apply/resume/
```

---

## 문제 해결

### 컨테이너가 시작되지 않음
```bash
# 로그 확인
docker-compose logs resume-optimizer

# 환경 변수 확인
docker-compose config
```

### 포트 충돌
```bash
# 포트 사용 확인
ss -lntp | grep 3002

# 다른 서비스 확인
docker-compose ps
```

### API 키 오류
```bash
# API 키 확인
grep DEEPSEEK_API_KEY .env

# DeepSeek API 상태 확인
curl https://api.deepseek.com/v1/models
```

### PDF 생성 실패
```bash
# 폰트 파일 확인
docker exec resume-optimizer ls -la /app/fonts/

# 데이터 디렉토리 권한 확인
ls -la /root/Resume/data/
```

---

## 업데이트 방법

```bash
cd /root/Resume

# 컨테이너 중지
docker-compose down

# 코드 업데이트 (또는 새로 빌드)
docker-compose build --no-cache

# 컨테이너 시작
docker-compose up -d
```

---

## 참조 문서

- [techspec.md](techspec.md) - 기술 사양
- [operation.md](operation.md) - 운영 가이드
- [security.md](security.md) - 보안 정책

이제 시스템이 준비되었습니다!
