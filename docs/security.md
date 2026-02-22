# 보안 정책 - Resume Optimizer Service

## 보안 원칙

### 1. 포트 보안

- **포트 Binding**: `127.0.0.1:3002`만 사용 (외부 노출 제한)
- **Caddy**: 도메인을 통한 HTTPS 접근만 허용
- **직접 포트 접근**: localhost만 허용

### 2. API 키 관리

- **DeepSeek API 키**: `.env` 파일에 저장 (절대 Git에 커밋 금지)
- **키 로테ーション**: 정기적으로 API 키 변경 권장
- **접근 제한**: API 키는 최소 권한 원칙 적용

### 3. 데이터 보안

- **PDF 저장소**: `/root/Easy_Apply/resume/` (제한된 접근)
- **기본 이력서**: 권한 확인 후 읽기 전용
- **임시 파일**: 사용 후 삭제 권장

---

## 보안 체크리스트

### 설치 시

- [ ] `.env` 파일 권한을 600으로 설정
- [ ] API 키가 `.gitignore`에 포함됨
- [ ] 포트가 localhost로만 바인딩됨
- [ ] Caddy SSL 인증서 설정됨

### 운영 시

- [ ] 정기적인 로그 모니터링
- [ ] 이상 요청 탐지
- [ ] API 키 주기적 변경
- [ ] 백업 파일 암호화 (필요시)

---

## 접근 제어

### 허용된 접근

| 서비스 | 접근 방법 | 비고 |
|--------|----------|------|
| API | https://resumeoptimizer.purplemg.cc | 인증서 자동 관리 |
| 관리 | localhost:3002 | 로컬만 |

### 차단된 접근

- 외부 IP의 직접 포트 3002 접근
- HTTP (비암호화) 요청
- 알 수 없는 출처의 요청

---

## 모니터링

### 로그 분석

```bash
# 에러 로그 모니터링
docker-compose logs | grep -i error

# 비정상적 요청 확인
docker-compose logs | grep -E "404|500|401"
```

### 이상 징후

- 비정상적으로 높은 API 사용량
- 동일한 IP에서의 반복 요청
- 예상치 못한 에러 발생

---

## 인시던트 대응

### API 키 유출 시

1. **즉시 조치**:
```bash
# DeepSeek API 키 취소
# https://platform.deepseek.com/ 에서 키 재생성
```

2. **환경 변수 업데이트**:
```bash
# 새 키로 .env 파일 업데이트
nano /root/Resume/.env

# 컨테이너 재시작
docker-compose restart
```

### 서비스 이상 시

1. 로그 확인:
```bash
docker-compose logs -f
```

2. 컨테이너 재시작:
```bash
docker-compose restart
```

3. 필요시 완전 재구축:
```bash
docker-compose down
docker-compose up -d --build
```

---

## 규정 준수

### 데이터 처리

- 이력서 데이터는 서버에 임시로만 저장
- PDF 생성 후 적절한 처리
- 개인정보 보호 정책 준수

### API 사용

- DeepSeek API 사용 약관 준수
- ATS API 사용 약관 준수
- 요청 제한( rate limiting) 준수

---

## 감사 로그

### 유지할 로그

```bash
# Docker 로그 확인
docker-compose logs > logs/$(date +%Y%m%d)-resume.log
```

### 로그 보관 기간

- **실시간 로그**: Docker 관리
- **보관 logs**: 30일 권장

---

## 참조

- [techspec.md](techspec.md) - 기술 사양
- [installation.md](installation.md) - 설치 가이드
- [operation.md](operation.md) - 운영 가이드
