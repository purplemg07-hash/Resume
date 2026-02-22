# Resume Optimizer Service - Technical Specification

## 1. Project Overview

### 프로젝트 개요
**Resume Optimizer Service**는 이력서를 채용 공고(Job Description)에 맞게 최적화하고, ATS(Applicant Tracking System) 점수를 높여주는 API 서비스입니다.

### 핵심 기능
1. **Resume Scoring**: 이력서와 채용공고의 매칭 점수 측정
2. **Resume Optimization**: AI 기반 이력서 재작성
3. **PDF Generation**: 텍스트 이력서를 PDF로 변환

---

## 2. Architecture

### 전체 구조도

```
┌─────────────────────────────────────────────────────────────┐
│                      Client Requests                         │
└─────────────────────┬───────────────────────────────────────┘
                      │
                      ▼
┌─────────────────────────────────────────────────────────────┐
│              Resume Optimizer Service (Port 3002)           │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │ server.ts   │  │ Optimizer   │  │   PDFService.ts    │  │
│  │ (Express)   │──│ Service.ts  │──│   (PDF 생성)        │  │
│  └─────────────┘  └─────────────┘  └─────────────────────┘  │
│         │                │                                   │
│         ▼                ▼                                   │
│  ┌─────────────┐  ┌─────────────┐                            │
│  │ DeepSeek    │  │ ATSClient   │                            │
│  │ Client.ts   │  │ (외부 API)  │                            │
│  └─────────────┘  └─────────────┘                            │
└─────────────────────────────────────────────────────────────┘
         │                    │
         ▼                    ▼
┌─────────────────┐  ┌─────────────────────┐
│  DeepSeek API   │  │   ATS API Server   │
│  (AI 분석/작성) │  │   (점수 계산)       │
└─────────────────┘  └─────────────────────┘
```

### 기술 스택
- **Runtime**: Node.js + TypeScript
- **Framework**: Express.js
- **PDF Library**: pdfmake
- **AI**: DeepSeek API
- **External API**: 자체 ATS API Server (포트 8003)

---

## 3. API Endpoints

### 3.1 기본 정보

| 도메인 | 포트 | 비고 |
|--------|------|------|
| resumeoptimizer.purplemg.cc | 3002 | Caddy → Express 모두 3002로 통일 |

### 3.2 엔드포인트 목록

| 엔드포인트 | 메서드 | 기능 |
|-----------|--------|------|
| `/` | GET | 서비스 버전 정보 반환 |
| `/health` | GET | ATS와 DeepSeek 연결 상태 확인 |
| `/base-resume` | GET | 기본 이력서 텍스트 조회 |
| `/optimize-resume` | POST | 전체 최적화流程 (재작성 + 점수 측정 + PDF 생성) |
| `/rewrite-resume` | POST | DeepSeek으로 이력서 재작성 |
| `/score-resume` | **POST** | **ATS로 이력서 점수 측정** |
| `/generate-pdf` | **POST** | **텍스트 이력서를 PDF로 변환** |

---

## 4. 기능 상세 분석

### 4.1 Resume Scoring (`/score-resume`)

#### 입력 (Request Body)

**형식 1: 단순 텍스트**
```typescript
{
  resume: string;          // 이력서 텍스트 (전체 텍스트)
  jobDescription: string; // 채용공고 텍스트
}
```

**형식 2: JSON 객체 (n8n 등에서 사용)**
```typescript
{
  jobId?: string;         // (선택) 잡 ID - 무시됨
  companyName?: string;   // (선택) 회사명 - 무시됨
  jobDescription: string; // 채용공고 (JSON 문자열 가능)
  // 예: "{\"target_title\":\"VP\",\"must_have_keywords\":[\"Accounting\",\"Finance\"]}"
  resume: string;         // 이력서 텍스트
}
```

> **jobDescription이 JSON 문자열인 경우**: `must_have_keywords`, `must_have_phrases`, `target_title`을 자동으로 파싱하여 텍스트로 변환합니다.

#### 출력 (Response)
```typescript
{
  atsScore: number;         // ATS 점수 (0~100)
  matchedKeywords: string[];   // 매칭된 키워드 목록
  missingKeywords: string[];    // 부족한 키워드 목록
  wordCount: number;        // 이력서 단어 수
}
```

#### 외부 API 연동

**ATS API**
- **URL**: `http://host.docker.internal:8003/api/v1/score`
- 타임아웃: 20초
- 재시도: 3회 (Exponential backoff)
- 실패 시: `atsScore: null`, `error: "ATS_API_UNAVAILABLE"`

**DeepSeek API**
- **URL**: DeepSeek API (모델: `deepseek-chat`)
- 타임아웃: 30초
- 재시도: 2회 (Exponential backoff)
- 실패 시: 500 에러 반환

---

### 4.2 Resume Optimization (`/optimize-resume`)

#### 입력 (Request Body)
```typescript
{
  jobDescription: string;  // 채용공고
  companyName: string;     // 목표 회사 (필수, PDF 파일명에 사용)
  options?: {
    minScore?: number;     // 최소 목표 점수 (기본값: 90)
    maxWords?: number;     // 최대 단어 수 (기본값: 650)
    maxLoops?: number;     // 최대 반복 횟수 (기본값: 7)
  }
}
```

#### 최적화 루프 흐름
```
1. INITIALIZE: JD 분석 후 첫 재작성
2. 루프 시작:
   - ATS로 점수 측정
   - 조기 종료 조건 확인 (점수 >= 90 또는 >= 75)
   - AI Coach 전략 결정 (STANDARD 또는 STRUCTURE_PIVOT)
   - DeepSeek으로 이력서 재작성
3. maxLoops 도달 시 최종 결과 반환
```

#### 출력 (Response)
```typescript
{
  optimizedResume: string;  // 최적화된 이력서 텍스트
  score: number;           // 최종 ATS 점수
  matchedKeywords: string[];
  missingKeywords: string[];
  iterations: number;       // 반복 횟수
  pdfPath?: string;         // 생성된 PDF 경로
}
```

---

### 4.3 PDF Generation (`/generate-pdf`)

#### 입력 (Request Body)
```typescript
{
  resume: string;           // 이력서 텍스트
  companyName: string;       // 회사명 (PDF 파일명에 사용)
}
```

#### 출력 (Response)
```typescript
{
  success: boolean;         // 성공 여부
  filePath: string;         // 서버 내 PDF 파일 경로 (예: /app/data/resume/google-20260217.pdf)
  downloadUrl?: string;     // 다운로드 URL (있는 경우)
  fileName: string;         // PDF 파일명 (예: google-20260217.pdf)
  createdAt: string;        // 생성 시간 (ISO 8601)
}
```

---

## 5. PDF 생성 파라미터

### 5.1 pdfmake 설정

**라이브러리**: pdfmake v0.2.x
**설치**: `npm install pdfmake`

### 5.2 폰트 설정

| 항목 | 값 | 비고 |
|------|-----|------|
| 기본 폰트 | Times New Roman | 파일: `times-new-roman.ttf` |
| 대체 폰트 | Helvetica | pdfmake 기본 내장 |
| 폰트 디렉토리 | `/app/fonts/` | Docker 볼륨 マ운트 |
| 폰트 크기 기본값 | 10pt | |
| 폰트 크기 헤더 | 11.5pt | 섹션 제목 |

**pdfmake 폰트 정의 예시**:
```typescript
import pdfMake from 'pdfmake/build/pdfmake';
import pdfFonts from 'pdfmake/build/vfs_fonts';

pdfMake.vfs = pdfFonts.pdfMake.vfs;

const fonts = {
  TimesNewRoman: {
    normal: '/app/fonts/times-new-roman.ttf',
    bold: '/app/fonts/times-new-roman.ttf',
    italics: '/app/fonts/times-new-roman.ttf',
    bolditalics: '/app/fonts/times-new-roman.ttf'
  }
};
```

### 5.3 페이지 설정

| 항목 | 값 | 비고 |
|------|-----|------|
| 용지 크기 | LETTER | 8.5in x 11in (215.9mm x 279.4mm) |
| 여백 | 25pt (0.35in) | 상하좌우 모두 동일 |
| 방향 | 세로 (Portrait) | 기본 |
| 줄 간격 | 1.15 | 본문 기준 |

### 5.4 섹션별 레이아웃

| 섹션 | 폰트 크기 | 스타일 | 정렬 | 여백 |
|-----|---------|--------|------|------|
| 이름 (Name) | 15.5pt | **굵게** | 중앙 | 하단 3pt |
| 제목 (Title) | 12pt | 보통 | 중앙 | 하단 2pt |
| 연락처 (Contact) | 10pt | 보통 | 중앙 | 하단 15pt |
| 섹션 헤더 | 11.5pt | **굵게** | 왼쪽 | 하단 3pt, 상단 8pt |
| 본문 | 10pt | 보통 | 왼쪽 | |
| Bullet Points | 10pt | 보통 | 왼쪽 | 들여쓰기 12pt |

### 5.5 Experience 섹션 로직

- **역할 수**: 최대 **4개**만 표시
- **우선순위 회사 순서**:
  1. Jefferies
  2. Samsung Techwin
  3. Hanwha Aerospace
  4. PURPLE MANAGEMENT
  5. Princeton Review
  6. ALIXPARTNERS
  7. Pinnacle
  8. (그 외: 최근순)
- **Bullet Points**: 각 역할당 최대 **8개**
- **날짜 형식**: "MMM YYYY" (예: "Jan 2020 - Present")

### 5.6 PDF 생성 응답 형식

```typescript
{
  success: boolean;      // 성공 여부
  filePath: string;      // 서버 내 PDF 파일 경로 (예: /app/data/resume/google-20260217.pdf)
  downloadUrl: string;   // 다운로드 가능한 URL (선택적)
  fileName: string;      // PDF 파일명 (예: google-20260217.pdf)
  createdAt: string;     // 생성 시간 (ISO 8601)
}
```

---

## 6. 환경 변수 설정

### 6.1 필수 환경변수

| 변수명 | 기본값 | 설명 |
|--------|--------|------|
| `PORT` | `3002` | Express 서버 포트 (Caddy와 동일하게 3002) |
| `ATS_API_URL` | `http://host.docker.internal:8003` | ATS 서비스 URL |
| `DEEPSEEK_API_KEY` | (필수) | DeepSeek API 키 |
| `DEEPSEEK_MODEL` | `deepseek-chat` | 사용할 DeepSeek 모델 |
| `BASE_RESUME_PATH` | `/app/data/base-resume.txt` | 기본 이력서 파일 경로 |
| `OUTPUT_RESUME_DIR` | `/app/data/resume` | 출력 PDF 저장 디렉토리 (호스트: `/root/Easy_Apply/resume`) |

### 6.2 Docker 실행 예시

**포트 매핑**: `-p 3002:3002`로 호스트와 컨테이너 모두 3002 포트 사용

**볼륨 설정**:
| 호스트 경로 | 컨테이너 경로 | 설명 |
|------------|--------------|------|
| `./data` | `/app/data` | 기본 데이터 (이력서 템플릿) |
| `/root/Resume/fonts` | `/app/fonts` | PDF 폰트 파일 |
| `/root/Easy_Apply/resume` | `/app/data/resume` | 생성된 PDF 저장소 |

```bash
docker run -d \
  --name resume-optimizer \
  -p 3002:3002 \
  -e PORT=3002 \
  -e ATS_API_URL=http://host.docker.internal:8003 \
  -e DEEPSEEK_API_KEY=your-api-key \
  -e DEEPSEEK_MODEL=deepseek-chat \
  -v /root/Resume/data:/app/data \
  -v /root/Resume/fonts:/app/fonts \
  -v /root/Easy_Apply/resume:/app/data/resume \
  --network resume-network \
  resume-optimizer
```

---

## 7. 현재 상태 및 개선 필요 사항

### 7.1 약점 분석

| 항목 | 현재 상태 | 개선 필요 |
|------|----------|----------|
| **포트 설정** | 3002 포트 사용 | ✅ 안정화됨 |
| **ATS API 의존성** | 외부 API (8003포트) 필수 | 자체 ATS 모듈 도입 고려 (V1) |
| **PDF 폰트** | Times New Roman만 지원 | 한글 폰트 (Noto Sans KR) 추가 필요 (V1) |
| **Error Handling** | 기본 에러 처리만 | 상세 에러 메시지, 로깅 개선 (V1) |
| **API 문서화** | 주석만 있음 | OpenAPI/Swagger 문서 필요 (V1) |
| **테스트** | 수동 테스트만 | 단위/통합 테스트 필요 (V1) |

### 7.2 ATS API Server (자체 구현)

**자체 구현한 ATS API Server**가 docker-compose로 실행됩니다:
- **포트**: 8003
- **엔드포인트**: `/api/v1/score`, `/health`
- **설치 위치**: `/root/Resume/ats_api/`

**Docker Compose로 자동 실행**:
```bash
# ats-api 서비스 자동 실행
docker-compose up -d
# -> ats-api (포트 8003) 자동 실행
```

### 7.3 Caddy 라우팅 상태 (2026-02-17 확인)

| URL | 내부 포트 | 상태 | 확인 |
|-----|----------|------|------|
| https://resumeoptimizer.purplemg.cc | 3002 | ✅ 설정 완료 | Caddyfile에서 확인됨 |

**Caddyfile 설정 내용** (확인됨):
```caddy
resumeoptimizer.purplemg.cc {
    reverse_proxy 127.0.0.1:3002
}
```

---

## 8. Deployment

### 8.1 Docker Compose (권장)

```yaml
version: '3.8'
services:
  resume-optimizer:
    build:
      context: .
      dockerfile: Dockerfile
    container_name: resume-optimizer
    ports:
      - "3002:3002"  # 호스트:컨테이너 (통일)
    environment:
      - PORT=3002
      - ATS_API_URL=${ATS_API_URL:-http://host.docker.internal:8003}
      - DEEPSEEK_API_KEY=${DEEPSEEK_API_KEY}
      - DEEPSEEK_MODEL=${DEEPSEEK_MODEL:-deepseek-chat}
      - BASE_RESUME_PATH=/app/data/base-resume.txt
      - OUTPUT_RESUME_DIR=/app/data/resume
    volumes:
      - ./data:/app/data
      - /root/Resume/fonts:/app/fonts
      - /root/Easy_Apply/resume:/app/data/resume
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "wget", "--spider", "-q", "http://localhost:3002/health"]
      interval: 30s
      timeout: 10s
      retries: 3
      start_period: 40s
    networks:
      - resume-network

networks:
  resume-network:
    driver: bridge
```

### 8.2 Caddy 설정

```caddy
resumeoptimizer.purplemg.cc {
    reverse_proxy 127.0.0.1:3002
}
```

---

## 9. 파일 구조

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
├── data/
│   ├── base-resume.txt     # 기본 이력서 템플릿
│   └── resume/             # 출력 PDF 저장 폴더
├── fonts/
│   └── times-new-roman.ttf
├── config/
│   └── docker-compose.yml.template
├── Dockerfile
├── docker-compose.yml
├── package.json
├── tsconfig.json
├── AGENTS.md
└── docs/
    └── techspec.md         # 이 문서
```

---

## 10. API 사용 예시

### 10.1 Resume Scoring (이력서 점수 측정)
```bash
curl -X POST https://resumeoptimizer.purplemg.cc/score-resume \
  -H "Content-Type: application/json" \
  -d '{
    "resume": "Experience: Software Engineer at Google...",
    "jobDescription": "Looking for Python developer with ML experience..."
  }'
```

**응답 예시:**
```json
{
  "atsScore": 75,
  "matchedKeywords": ["Python", "Machine Learning", "Software Engineer"],
  "missingKeywords": ["TensorFlow", "PyTorch", "Data Analysis"],
  "wordCount": 450
}
```

### 10.2 PDF Generation (PDF 생성)
```bash
curl -X POST https://resumeoptimizer.purplemg.cc/generate-pdf \
  -H "Content-Type: application/json" \
  -d '{
    "resume": "John Doe\nSoftware Engineer\n...",
    "companyName": "Google"
  }'
```

**응답 예시:**
```json
{
  "success": true,
  "filePath": "/app/data/resume/google-20260217.pdf",
  "downloadUrl": "https://resumeoptimizer.purplemg.cc/resume/google-20260217.pdf",
  "fileName": "google-20260217.pdf",
  "createdAt": "2026-02-17T10:30:00.000Z"
}
```

### 10.3 Resume Rewrite (이력서 재작성)
```bash
curl -X POST https://resumeoptimizer.purplemg.cc/rewrite-resume \
  -H "Content-Type: application/json" \
  -d '{
    "resume": "Worked at Google as software engineer...",
    "jobDescription": "Looking for Python developer...",
    "targetCompany": "Google"
  }'
```

### 10.4 Full Optimization (전체 최적화)
```bash
curl -X POST https://resumeoptimizer.purplemg.cc/optimize-resume \
  -H "Content-Type: application/json" \
  -d '{
    "jobDescription": "Looking for Python developer with ML experience",
    "companyName": "Google",
    "options": {
      "minScore": 90,
      "maxWords": 650,
      "maxLoops": 7
    }
  }'
```

**응답 예시:**
```json
{
  "optimizedResume": "John Doe\nSenior Software Engineer...",
  "score": 92,
  "matchedKeywords": ["Python", "Machine Learning", "TensorFlow"],
  "missingKeywords": [],
  "iterations": 5,
  "pdfPath": "/app/data/resume/google-optimized-20260217.pdf"
}
```

### 10.5 Get Base Resume (기본 이력서 조회)
```bash
curl https://resumeoptimizer.purplemg.cc/base-resume
```

### 10.6 Health Check (상태 확인)
```bash
curl https://resumeoptimizer.purplemg.cc/health
```

**응답 예시:**
```json
{
  "status": "healthy",
  "timestamp": "2026-02-17T10:30:00.000Z",
  "services": {
    "deepseek": "connected",
    "ats": "connected"
  }
}
```

---

*Last Updated: 2026-02-17*
