# Resume Optimizer Service - 개발을 위한 지침

## 에이전트에게 중요한 지시사항

**이 프로젝트를 개발하거나 수정할 때는 반드시 다음 단계를 따르세요:**

1. **먼저 문서 읽기**: `/root/Resume/docs/` 폴더에 있는 모든 문서를 먼저 읽고 이해하세요.
2. **시스템 이해**: 문서를 통해 전체 시스템 아키텍처, API 스펙, PDF 생성 파라미터를 파악하세요.
3. **참조하며 개발**: 개발 시 docs 폴더의 문서들을 반드시 참조하세요.
4. **일관성 유지**: 기존의 아키텍처 패턴과 techspec.md의 스펙을 따르세요.
5. **전역 규칙 준수**: `/root/.claude/CLAUDE.md`의 전역 규칙(Caddy, WireGuard, 포트 규칙)을 반드시 따르세요.

### 반드시 참조할 문서
- `docs/techspec.md` - 기술 사양, API 스펙, PDF 파라미터
- `docs/installation.md` - 설치 방법과 설정
- `docs/operation.md` - 운영, 모니터링, 문제 해결
- `docs/security.md` - 보안 정책
- `docs/architecture.md` - 시스템 구조

---

## 이 시스템이 하는 일 (간단 요약)

- `/score-resume` → 이력서 + 채용공고 → ATS 점수 반환
- `/generate-pdf` → 이력서 텍스트 → PDF 파일 생성
- `/optimize-resume` → 이력서 최적화 → PDF 생성 (전체 플로우)

**핵심 설정**:
- 포트: 3002 (Caddy와 동일)
- PDF 라이브러리: pdfmake
- AI: DeepSeek API
- 외부 API: ATS (Resume Matcher)

---

## 초간단 시작 (3단계)

### 1단계: 환경 변수 설정

```bash
# .env 파일 생성
cat > /root/Resume/.env << 'EOF'
DEEPSEEK_API_KEY=sk-be783dc9d59648128e8202b02ed039e4
DEEPSEEK_MODEL=deepseek-chat
PORT=3002
ATS_API_URL=http://host.docker.internal:8003
EOF
```

### 2단계: Docker Compose로 실행

```bash
cd /root/Resume

# 템플릿 복사
cp config/docker-compose.yml.template docker-compose.yml

# 컨테이너 빌드 및 실행
docker-compose up -d
```

### 3단계: 작동 확인

```bash
# 1. 서비스 상태 확인
curl https://resumeoptimizer.purplemg.cc/health

# 2. 이력서 점수 측정 테스트
curl -X POST https://resumeoptimizer.purplemg.cc/score-resume \
  -H "Content-Type: application/json" \
  -d '{"resume": "Experience: Software Engineer at Google", "jobDescription": "Looking for Python developer"}'

# 3. PDF 생성 테스트
curl -X POST https://resumeoptimizer.purplemg.cc/generate-pdf \
  -H "Content-Type: application/json" \
  -d '{"resume": "John Doe\nSoftware Engineer", "companyName": "Google"}'
```

---

## 완전 초기화 방법

```bash
# 컨테이너 중지 및 삭제
docker-compose down

# 볼륨 포함 완전 삭제
docker-compose down -v

# 다시 시작
docker-compose up -d
```

---

## 프로젝트 구조

```
/root/Resume/
├── docker-compose.yml        # Docker Compose 설정
├── Dockerfile               # Docker 이미지 설정
├── package.json             # Node.js 의존성
├── tsconfig.json            # TypeScript 설정
├── .env                     # 환경 변수 (민감)
├── .gitignore               # Git 무시 파일
├── CLAUDE.md               # 이 파일 에이전트 지침
├── - src/                     # 소스 코드
│   ├── server.ts           # Express 서버 & API
│   ├── config.ts           # 환경변수 설정
│   ├── clients/
│   │   ├── DeepSeekClient.ts   # AI API 클라이언트
│   │   └── ATSClient.ts       # ATS 점수 클라이언트
│   ├── services/
│   │   ├── OptimizerService.ts # 이력서 최적화
│   │   └── PDFService.ts      # PDF 생성
│   └── utils/
│       ├── fileUtils.ts    # 파일 유틸리티
│       ├── textParser.ts   # 텍스트 파싱
│       └── healthCheck.ts  # 헬스체크
├── data/                    # 데이터 디렉토리
│   ├── base-resume.txt    # 기본 이력서 템플릿
│   └── resume/            # 출력 PDF 저장 폴더
├── fonts/                  # 폰트 파일
│   └── times-new-roman.ttf
├── config/                  # 설정 템플릿
│   └── docker-compose.yml.template
├── scripts/                # 스크립트
└── docs/                   # 📚 상세 문서 (반드시 참조!)
    ├── techspec.md        # 기술 사양
    ├── installation.md    # 설치 가이드
    ├── operation.md       # 운영 가이드
    ├── security.md        # 보안 정책
    └── architecture.md    # 시스템 구조
```

---

## 주요 설정 (핵심만)

### Docker Compose 필수 설정
```yaml
services:
  resume-optimizer:
    build: .
    ports:
      - "3002:3002"  # ⚠️ 3002 포트 사용
    environment:
      - PORT=3002
      - DEEPSEEK_API_KEY=${DEEPSEEK_API_KEY}
      - ATS_API_URL=http://host.docker.internal:8003
    volumes:
      - ./data:/app/data
      - ./fonts:/app/fonts
```

### Caddy 라우팅 (이미 설정됨)
```caddy
resumeoptimizer.purplemg.cc {
    reverse_proxy 127.0.0.1:3002
}
```

---

## API 엔드포인트 (핵심만)

| 엔드포인트 | 메서드 | 기능 |
|-----------|--------|------|
| `/score-resume` | POST | 이력서 점수 측정 |
| `/generate-pdf` | POST | PDF 생성 |
| `/optimize-resume` | POST | 전체 최적화 |
| `/health` | GET | 상태 확인 |

### 요청/응답 스펙은 반드시 docs/techspec.md를 참조하세요!

---

## 문제 해결 (간단 버전)

### 서비스가 응답 없음
```bash
docker-compose logs -f
docker-compose restart
```

### PDF 생성 실패
```bash
# 폰트 파일 확인
ls -la /root/Resume/fonts/

# 컨테이너 재시작
docker-compose restart resume-optimizer
```

### DeepSeek API 오류
```bash
# API 키 확인
echo $DEEPSEEK_API_KEY

# 로그 확인
docker-compose logs resume-optimizer | grep DeepSeek
```

---

## 개발 시 참고사항

1. **API 스펙 준수**: 모든 API 요청/응답 형식은 techspec.md를 따르세요.
2. **PDF 파라미터**: pdfmake 설정, 폰트, 레이아웃은 techspec.md의 값을 사용하세요.
3. **포트 규칙**: 3002 포트만 사용 (전역 규칙 준수)
4. **Caddy 재사용**: 새로운 Caddy 설정 대신 기존 Caddyfile을 사용하세요.
5. **문서 참조**: 모든 상세 내용은 `/root/Resume/docs/` 참조

---

**에이전트에게 다시 한 번 강조**: 개발이나 수정 작업을 시작하기 전에 `/root/Resume/docs/` 폴더의 문서들을 꼭 읽고 이해하세요. 특히 `techspec.md`의 API 스펙과 PDF 파라미터를 반드시 준수해야 합니다.
