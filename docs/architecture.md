# 시스템 아키텍처 - Resume Optimizer Service

## 개요

Resume Optimizer Service는 이력서를 채용 공고에 맞게 최적화하고 ATS 점수를 높여주는 API 서비스입니다.

---

## 아키텍처 다이어그램

```
┌─────────────────────────────────────────────────────────────────┐
│                        Client Requests                           │
│         (https://resumeoptimizer.purplemg.cc/*)                 │
└─────────────────────────────┬───────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                     Caddy (포트 443)                             │
│              (TLS 종단, 리버스 프록시)                            │
│     resumeoptimizer.purplemg.cc → 127.0.0.1:3002              │
└─────────────────────────────┬───────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│              Resume Optimizer Service (포트 3002)               │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │                    Express Server                         │  │
│  │  ┌────────────┐  ┌────────────┐  ┌─────────────────┐   │  │
│  │  │ /score-    │  │ /generate- │  │ /optimize-     │   │  │
│  │  │ resume     │  │ pdf        │  │ resume         │   │  │
│  │  └─────┬──────┘  └─────┬──────┘  └───────┬────────┘   │  │
│  └────────┼───────────────┼──────────────────┼────────────┘  │
│           │               │                  │                │
│           ▼               ▼                  ▼                │
│  ┌────────────┐  ┌────────────┐  ┌──────────────────────┐   │
│  │ ATSClient  │  │ PDFService │  │ OptimizerService     │   │
│  │            │  │ (pdfmake)  │  │                      │   │
│  └─────┬──────┘  └─────┬──────┘  └──────────┬───────────┘   │
│        │               │                     │                │
│        ▼               │                     ▼                │
│  ┌──────────┐          │            ┌──────────────┐          │
│  │ ATS API  │          │            │ DeepSeek    │          │
│  │(外部)    │          │            │ Client      │          │
│  └──────────┘          │            └──────┬───────┘          │
│                        ▼                     ▼                  │
│                 ┌──────────┐         ┌────────────┐            │
│                 │ PDF Files│         │DeepSeek API│            │
│                 │ (/data/) │         │(外部)      │            │
│                 └──────────┘         └────────────┘            │
└─────────────────────────────────────────────────────────────────┘
```

---

## 컴포넌트 설명

### 1. Caddy (리버스 프록시)

- **역할**: TLS 종단, 도메인 기반 라우팅
- **포트**: 443 (HTTPS)
- **설정**: `/root/Caddy/Caddyfile`
- **연결**: `resumeoptimizer.purplemg.cc` → `127.0.0.1:3002`

### 2. Express Server (메인 서비스)

- **역할**: API 요청 처리, 비즈니스 로직
- **포트**: 3002
- **언어**: TypeScript / Node.js

### 3. 클라이언트 모듈

#### DeepSeekClient
- **역할**: AI 기반 이력서 분석 및 재작성
- **연동**: DeepSeek API (deepseek-chat 모델)
- **타임아웃**: 30초

#### ATSClient
- **역할**: 이력서 점수 계산
- **연동**: ATS (Resume Matcher) API
- **포트**: 8003
- **타임아웃**: 20초

### 4. 서비스 모듈

#### OptimizerService
- **역할**: 이력서 최적화 루프 관리
- **기능**:
  - JD 분석
  - 이력서 재작성
  - 점수 측정 반복

#### PDFService
- **역할**: 이력서 텍스트 → PDF 변환
- **라이브러리**: pdfmake
- **출력**: `/app/data/resume/`

---

## 데이터 흐름

### 1. 이력서 점수 측정 (/score-resume)

```
Client Request
    │
    ▼
Express (/score-resume)
    │
    ├──▶ ATSClient ──▶ ATS API (8003)
    │                      │
    ▼                      ▼
Response ◀────────────── Score Result
```

### 2. PDF 생성 (/generate-pdf)

```
Client Request
    │
    ▼
Express (/generate-pdf)
    │
    ├──▶ PDFService (pdfmake)
    │           │
    │           ▼
    │     /app/data/resume/*.pdf
    │
    ▼
Response (filePath, downloadUrl)
```

### 3. 전체 최적화 (/optimize-resume)

```
Client Request
    │
    ▼
Express (/optimize-resume)
    │
    ├──▶ OptimizerService
    │     │
    │     ├──▶ DeepSeekClient (JD 분석)
    │     │
    │     ├── Loop (maxLoops)
    │     │   ├──▶ ATSClient (점수 측정)
    │     │   │
    │     │   ├──▶ DeepSeekClient (재작성)
    │     │   │
    │     │   └──▶ 조건 检查 (조기 종료)
    │     │
    │     └──▶ PDFService (PDF 생성)
    │
    ▼
Response (optimizedResume, score, pdfPath)
```

---

## 네트워크

### 포트 매핑

| 서비스 | 호스트 포트 | 컨테이너 포트 | 바인딩 |
|--------|------------|--------------|--------|
| Caddy | 443 | - | 0.0.0.0 |
| Express | 3002 | 3002 | 127.0.0.1 |
| ATS API | 8003 | 8003 | localhost |

###防火墙 규칙

- **ingress**: HTTPS (443)만 허용
- **egress**: 필요한 외부 API만 허용

---

## 스토리지

### 볼륨

| 호스트 경로 | 컨테이너 경로 | 용도 |
|------------|--------------|------|
| `/root/Resume/data` | `/app/data` | 이력서 저장 |
| `/root/Easy_Apply/resume` | `/app/data/resume` | PDF 저장 |
| `/root/Resume/fonts` | `/app/fonts` | PDF 폰트 |

### 파일 구조

```
/root/Resume/data/
├── base-resume.txt      # 기본 이력서 템플릿
└── resume/             # 생성된 PDF
    ├── google-20260217.pdf
    ├── apple-20260218.pdf
    └── ...
```

---

## 보안 아키텍처

### 계층별 보안

1. **Layer 1 - 네트워크**
   - Caddy TLS 암호화
   - localhost only 포트

2. **Layer 2 - 애플리케이션**
   - API 키 관리
   - 입력 검증

3. **Layer 3 - 데이터**
   - 파일 권한 관리
   - 임시 파일 정리

---

## 확장성

### 현재 상태
- 단일 인스턴스
- 로컬 스토리지

### 향후 확장
- 로드밸런싱 (여러 인스턴스)
- 객체 스토리지 (S3 등)
- 캐싱 (Redis)

---

## 의존성

### 외부 서비스

| 서비스 | 용도 | 필수 |
|--------|------|------|
| DeepSeek API | AI 분석/재작성 | 예 |
| ATS API | 점수 계산 | 예 |

### 내부 서비스

| 서비스 | 용도 | 필수 |
|--------|------|------|
| Caddy | 리버스 프록시 | 예 |
| Docker | 컨테이너화 | 예 |

---

## 참조

- [techspec.md](techspec.md) - 기술 사양
- [installation.md](installation.md) - 설치 가이드
- [operation.md](operation.md) - 운영 가이드
