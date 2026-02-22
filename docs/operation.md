# 운영 가이드 - Resume Optimizer Service

## 일상 운영

### 서비스 상태 확인

```bash
# 컨테이너 상태
docker-compose ps

# 헬스체크
curl https://resumeoptimizer.purplemg.cc/health

# 상세 로그
docker-compose logs -f
```

### 재시작

```bash
# 간단 재시작
docker-compose restart

# 완전 초기화
docker-compose down
docker-compose up -d
```

---

## 모니터링

### 로그 확인

```bash
# 실시간 로그
docker-compose logs -f

# 최근 로그만
docker-compose logs --tail=100

# 에러만 필터링
docker-compose logs | grep -i error
```

### 리소스 사용량

```bash
# 컨테이너 리소스
docker stats resume-optimizer

# 상세 정보
docker inspect resume-optimizer
```

### 디스크 사용량

```bash
# PDF 출력 폴더 크기
du -sh /root/Easy_Apply/resume/

# 전체 프로젝트 크기
du -sh /root/Resume/
```

---

## 백업 및 복원

### 백업

```bash
# 데이터 백업
tar -czvf resume-backup-$(date +%Y%m%d).tar.gz \
  /root/Resume/data/ \
  /root/Resume/.env
```

### 복원

```bash
# 백업에서 복원
tar -xzvf resume-backup-20260217.tar.gz -C /

# 컨테이너 재시작
docker-compose restart
```

---

## 유지보수

### 로그 로테이션

Docker가 자동으로 처리하지만, 수동으로 설정:

```bash
# 로그 파일 확인
ls -la /var/lib/docker/containers/

# Docker 로그 설정 확인
docker info | grep "Log Path"
```

### 임시 파일 정리

```bash
# 오래된 PDF 파일 정리 (30일 이상)
find /root/Easy_Apply/resume/ -type f -mtime +30 -delete

# Docker 빌드 캐시 정리
docker builder prune -f
```

---

## 확장

### 수동 스케일링

```bash
# 컨테이너 수 확장 (현재 단일 인스턴스만 지원)
docker-compose up -d --scale resume-optimizer=2
# 참고: 세션Affinity나 로드밸런서 설정 필요
```

### 리소스 제한

```yaml
# docker-compose.yml에 추가
deploy:
  resources:
    limits:
      cpus: '1'
      memory: 1G
    reservations:
      cpus: '0.5'
      memory: 512M
```

---

## 문제 해결

### 서비스 응답 없음

1. 컨테이너 상태 확인:
```bash
docker-compose ps
```

2. 로그 확인:
```bash
docker-compose logs resume-optimizer
```

3. 재시작:
```bash
docker-compose restart
```

### API 타임아웃

1. DeepSeek API 상태 확인:
```bash
curl https://api.deepseek.com/v1/models
```

2. ATS 서비스 확인:
```bash
curl http://localhost:8003/health
```

### PDF 생성 실패

1. 폰트 파일 확인:
```bash
docker exec resume-optimizer ls -la /app/fonts/
```

2. 디렉토리 권한 확인:
```bash
ls -la /root/Easy_Apply/resume/
```

3. 디버그 모드:
```bash
# docker-compose.yml에 추가
environment:
  - DEBUG=true
```

---

## 성능 튜닝

### 권장 사양

- **CPU**: 1코어 이상
- **메모리**: 1GB 이상
- **디스크**: 최소 1GB (PDF 저장용)

### 최적화 팁

1. **불필요한 로그 삭제** - 정기적으로 로그 파일 정리
2. **PDF 자동 정리** - 30일 이상된 PDF 자동 삭제 스크립트 사용
3. **Docker 캐시 정리** - 정기적으로 빌드 캐시 정리

---

## 참조

- [techspec.md](techspec.md) - 기술 사양
- [installation.md](installation.md) - 설치 가이드
- [security.md](security.md) - 보안 정책
