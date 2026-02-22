# Resume Optimizer Service

이력서를 채용 공고에 맞게 최적화하고 ATS 점수를 높여주는 API 서비스입니다.

## 주요 기능

- **이력서 점수 측정** (`/score-resume`): 이력서와 채용공고의 매칭 점수 계산
- **PDF 생성** (`/generate-pdf`): 이력서 텍스트를 PDF로 변환
- **이력서 최적화** (`/optimize-resume`): AI 기반 이력서 재작성 + PDF 생성
- **이력서 재작성** (`/rewrite-resume`): DeepSeek AI를 활용한 이력서 재작성

## 서비스 정보

| 항목 | 값 |
|------|-----|
| 도메인 | https://resumeoptimizer.purplemg.cc |
| 포트 | 3002 |
| 상태 확인 | `/health` |

## 빠른 시작

### 1단계: 환경 설정

```bash
# .env 파일 생성
cat > /root/Resume/.env << 'EOF'
DEEPSEEK_API_KEY=sk-xxxxxxxxxxxxxxxx
DEEPSEEK_MODEL=deepseek-chat
PORT=3002
ATS_API_URL=http://host.docker.internal:8003
EOF
```

### 2단계: 실행

```bash
cd /root/Resume

# 템플릿 복사
cp config/docker-compose.yml.template docker-compose.yml

# 컨테이너 빌드 및 실행
docker-compose up -d
```

### 3단계: 테스트

```bash
# 헬스체크
curl https://resumeoptimizer.purplemg.cc/health

# 이력서 점수 측정
curl -X POST https://resumeoptimizer.purplemg.cc/score-resume \
  -H "Content-Type: application/json" \
  -d '{"resume": "Experience: Software Engineer", "jobDescription": "Looking for Python developer"}'

# PDF 생성
curl -X POST https://resumeoptimizer.purplemg.cc/generate-pdf \
  -H "Content-Type: application/json" \
  -d '{"resume": "John Doe\nSoftware Engineer", "companyName": "Google"}'

# 전체 최적화 (재작성 + 점수 측정 + PDF 생성)
curl -X POST https://resumeoptimizer.purplemg.cc/optimize-resume \
  -H "Content-Type: application/json" \
  -d '{"jobDescription": "Looking for Python developer", "companyName": "Google"}'
```

## 기술 스택

- **Runtime**: Node.js + TypeScript
- **Framework**: Express.js
- **PDF Library**: pdfmake
- **AI**: DeepSeek API
- **외부 API**: ATS (Resume Matcher)

## 프로젝트 구조

```
Resume/
├── src/
│   ├── server.ts           # Express 서버 & API 엔드포인트
│   ├── config.ts           # 환경변수 설정
│   ├── clients/
│   │   ├── DeepSeekClient.ts   # AI API 클라이언트
│   │   └── ATSClient.ts         # ATS 점수 계산 클라이언트
│   ├── services/
│   │   ├── OptimizerService.ts # 이력서 최적화 로직
│   │   └── PDFService.ts       # PDF 생성 로직
│   └── utils/
│       ├── fileUtils.ts    # 파일 유틸리티
│       └── healthCheck.ts  # 헬스체크
├── data/                   # 데이터 (이력서, PDF)
│   ├── base-resume.txt    # 기본 이력서 템플릿
│   └── resume/           # 출력 PDF 저장 폴더
├── fonts/                 # PDF 폰트
│   └── times-new-roman.ttf
├── config/                # 설정 템플릿
├── docs/                  # 문서
└── AGENTS.md             # 팀 구성 및 작업 내용
```

## 문서

- [installation.md](docs/installation.md) - 설치 가이드
- [operation.md](docs/operation.md) - 운영 가이드
- [security.md](docs/security.md) - 보안 정책
- [architecture.md](docs/architecture.md) - 시스템 구조
- [techspec.md](docs/techspec.md) - 기술 사양
- [AGENTS.md](AGENTS.md) - 팀 구성 및 작업 내용

## 라이선스

MIT
