// API 엔드포인트 통합 테스트
import request from 'supertest';
import express from 'express';

// 외부 의존성을 모킹
jest.mock('../../src/clients/ATSClient');
jest.mock('../../src/clients/DeepSeekClient');
jest.mock('../../src/services/PDFService');
jest.mock('../../src/utils/fileUtils');

// config 모킹 - 테스트 환경 값
jest.mock('../../src/config', () => ({
  config: {
    port: 0, // 랜덤 포트 (listen에서 OS가 할당)
    deepseekApiKey: 'test-key',
    deepseekModel: 'deepseek-chat',
    atsApiUrl: 'http://localhost:8003',
    baseResumePath: '/tmp/test-resume.txt',
    outputResumeDir: '/tmp/test-output',
    baseUrl: 'http://localhost',
  },
}));

// 모킹된 모듈 가져오기
import { ATSClient } from '../../src/clients/ATSClient';
import { DeepSeekClient } from '../../src/clients/DeepSeekClient';
import { PDFService } from '../../src/services/PDFService';
import { readBaseResume } from '../../src/utils/fileUtils';

// 모킹 설정
const MockATSClient = ATSClient as jest.MockedClass<typeof ATSClient>;
const MockDeepSeekClient = DeepSeekClient as jest.MockedClass<typeof DeepSeekClient>;
const MockPDFService = PDFService as jest.MockedClass<typeof PDFService>;
const mockReadBaseResume = readBaseResume as jest.MockedFunction<typeof readBaseResume>;

// healthCheck도 모킹
jest.mock('../../src/utils/healthCheck', () => ({
  healthCheck: jest.fn().mockResolvedValue({
    status: 'ok',
    timestamp: new Date().toISOString(),
    services: {
      ats: { status: 'healthy', message: 'ATS API connected' },
      deepseek: { status: 'healthy', message: 'DeepSeek API connected' },
    },
  }),
}));

let app: express.Application;

beforeAll(async () => {
  // 모킹 메서드 기본값 설정
  MockATSClient.prototype.getScore = jest.fn().mockResolvedValue({
    atsScore: 80,
    matchedKeywords: ['python', 'react'],
    missingKeywords: ['docker'],
    wordCount: 250,
  });

  MockDeepSeekClient.prototype.rewriteResume = jest.fn().mockResolvedValue('Optimized resume text');
  MockDeepSeekClient.prototype.analyzeJobDescription = jest.fn().mockResolvedValue('{}');
  MockDeepSeekClient.prototype.getCoachingStrategy = jest.fn().mockResolvedValue('STANDARD');

  MockPDFService.prototype.generatePDF = jest.fn().mockResolvedValue({
    success: true,
    filePath: '/tmp/test-output/google-20260217.pdf',
    fileName: 'google-20260217.pdf',
    createdAt: new Date().toISOString(),
  });

  mockReadBaseResume.mockResolvedValue('Base resume text here');

  // app 모듈 임포트 (모킹 후)
  const serverModule = await import('../../src/server');
  app = serverModule.default;
});

describe('API 엔드포인트 통합 테스트', () => {
  // === GET / ===
  describe('GET /', () => {
    it('서비스 정보를 반환해야 한다', async () => {
      const res = await request(app).get('/');

      expect(res.status).toBe(200);
      expect(res.body.name).toBe('Resume Optimizer Service');
      expect(res.body.version).toBeDefined();
      expect(res.body.endpoints).toBeInstanceOf(Array);
    });
  });

  // === GET /health ===
  describe('GET /health', () => {
    it('헬스체크 상태를 반환해야 한다', async () => {
      const res = await request(app).get('/health');

      expect(res.status).toBe(200);
      expect(res.body.status).toBeDefined();
      expect(res.body.services).toBeDefined();
    });
  });

  // === POST /score-resume ===
  describe('POST /score-resume', () => {
    it('정상 요청 시 점수를 반환해야 한다', async () => {
      const res = await request(app)
        .post('/score-resume')
        .send({
          resume: 'Software Engineer with Python experience',
          jobDescription: 'Looking for a Python developer',
        });

      expect(res.status).toBe(200);
      expect(res.body.atsScore).toBeDefined();
      expect(typeof res.body.atsScore).toBe('number');
    });

    it('resume 누락 시 400을 반환해야 한다', async () => {
      const res = await request(app)
        .post('/score-resume')
        .send({ jobDescription: 'test' });

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('Missing required fields');
    });

    it('jobDescription 누락 시 400을 반환해야 한다', async () => {
      const res = await request(app)
        .post('/score-resume')
        .send({ resume: 'test' });

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('Missing required fields');
    });

    it('빈 body 시 400을 반환해야 한다', async () => {
      const res = await request(app)
        .post('/score-resume')
        .send({});

      expect(res.status).toBe(400);
    });
  });

  // === POST /generate-pdf ===
  describe('POST /generate-pdf', () => {
    it('정상 요청 시 PDF 결과를 반환해야 한다', async () => {
      const res = await request(app)
        .post('/generate-pdf')
        .send({
          resume: 'John Doe\nSoftware Engineer\nemail@test.com',
          companyName: 'Google',
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.fileName).toBeDefined();
    });

    it('resume 누락 시 400을 반환해야 한다', async () => {
      const res = await request(app)
        .post('/generate-pdf')
        .send({ companyName: 'Google' });

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('Missing required fields');
    });

    it('companyName 누락 시 400을 반환해야 한다', async () => {
      const res = await request(app)
        .post('/generate-pdf')
        .send({ resume: 'test resume' });

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('Missing required fields');
    });
  });

  // === POST /rewrite-resume ===
  describe('POST /rewrite-resume', () => {
    it('정상 요청 시 재작성된 이력서를 반환해야 한다', async () => {
      const res = await request(app)
        .post('/rewrite-resume')
        .send({
          resume: 'My resume',
          jobDescription: 'Python developer needed',
        });

      expect(res.status).toBe(200);
      expect(res.body.optimizedResume).toBeDefined();
    });

    it('필수 필드 누락 시 400을 반환해야 한다', async () => {
      const res = await request(app)
        .post('/rewrite-resume')
        .send({ resume: 'test' });

      expect(res.status).toBe(400);
    });

    it('strategy 파라미터를 전달할 수 있어야 한다', async () => {
      const res = await request(app)
        .post('/rewrite-resume')
        .send({
          resume: 'resume',
          jobDescription: 'job desc',
          strategy: 'STRUCTURE_PIVOT',
        });

      expect(res.status).toBe(200);
    });
  });

  // === POST /optimize-resume ===
  describe('POST /optimize-resume', () => {
    it('정상 요청 시 최적화 결과를 반환해야 한다', async () => {
      // 최적화 루프가 한 번만 돌도록 높은 점수 반환
      MockATSClient.prototype.getScore = jest.fn().mockResolvedValue({
        atsScore: 95,
        matchedKeywords: ['python'],
        missingKeywords: [],
        wordCount: 300,
      });

      const res = await request(app)
        .post('/optimize-resume')
        .send({
          jobDescription: 'Python developer needed',
          companyName: 'Google',
        });

      expect(res.status).toBe(200);
      expect(res.body.optimizedResume).toBeDefined();
      expect(res.body.score).toBeDefined();
      expect(res.body.iterations).toBeDefined();
    });

    it('jobDescription 누락 시 400을 반환해야 한다', async () => {
      const res = await request(app)
        .post('/optimize-resume')
        .send({ companyName: 'Google' });

      expect(res.status).toBe(400);
    });

    it('companyName 누락 시 400을 반환해야 한다', async () => {
      const res = await request(app)
        .post('/optimize-resume')
        .send({ jobDescription: 'test' });

      expect(res.status).toBe(400);
    });

    it('options 파라미터를 전달할 수 있어야 한다', async () => {
      MockATSClient.prototype.getScore = jest.fn().mockResolvedValue({
        atsScore: 95,
        matchedKeywords: [],
        missingKeywords: [],
        wordCount: 200,
      });

      const res = await request(app)
        .post('/optimize-resume')
        .send({
          jobDescription: 'job desc',
          companyName: 'TestCo',
          options: { minScore: 80, maxWords: 500, maxLoops: 3 },
        });

      expect(res.status).toBe(200);
    });
  });

  // === GET /base-resume ===
  describe('GET /base-resume', () => {
    it('기본 이력서 텍스트를 반환해야 한다', async () => {
      const res = await request(app).get('/base-resume');

      expect(res.status).toBe(200);
      expect(res.body.resume).toBeDefined();
    });
  });

  // === 존재하지 않는 경로 ===
  describe('존재하지 않는 경로', () => {
    it('GET /nonexistent 는 404를 반환해야 한다', async () => {
      const res = await request(app).get('/nonexistent');

      expect(res.status).toBe(404);
    });
  });
});
