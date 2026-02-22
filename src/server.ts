import express, { Request, Response } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { config } from './config';
import { ATSClient } from './clients/ATSClient';
import { DeepSeekClient } from './clients/DeepSeekClient';
import { PDFService } from './services/PDFService';
import { OptimizerService } from './services/OptimizerService';
import { readBaseResume } from './utils/fileUtils';
import { healthCheck } from './utils/healthCheck';

dotenv.config();

const app = express();
const atsClient = new ATSClient();
const deepSeekClient = new DeepSeekClient();
const pdfService = new PDFService();
const optimizerService = new OptimizerService(deepSeekClient, atsClient, pdfService);

app.use(cors());
app.use(express.json());

// PDF 파일 정적 서빙 (downloads 경로)
app.use('/downloads', express.static(config.outputResumeDir));

// 기본 라우트
app.get('/', (req: Request, res: Response) => {
  res.json({
    name: 'Resume Optimizer Service',
    version: '1.0.0',
    endpoints: ['/health', '/score-resume', '/generate-pdf', '/optimize-resume']
  });
});

// 헬스체크
app.get('/health', async (req: Request, res: Response) => {
  const status = await healthCheck(atsClient, deepSeekClient);
  res.json(status);
});

// 기본 이력서 조회
app.get('/base-resume', async (req: Request, res: Response) => {
  try {
    const resume = await readBaseResume();
    res.json({ resume });
  } catch (error) {
    res.status(500).json({ error: 'Failed to read base resume' });
  }
});

// 이력서 점수 측정
app.post('/score-resume', async (req: Request, res: Response) => {
  try {
    // 다양한 요청 형식 지원
    let { resume, jobDescription } = req.body;

    // jobId, companyName이 있으면 무시 (하위 호환)
    if (req.body.jobId) resume = req.body.resume;
    if (req.body.companyName) jobDescription = req.body.jobDescription;

    // jobDescription이 JSON 문자열이면 파싱
    if (typeof jobDescription === 'string' && jobDescription.startsWith('{')) {
      try {
        const parsed = JSON.parse(jobDescription);
        const keywords = parsed.must_have_keywords || [];
        const phrases = parsed.must_have_phrases || [];
        const targetTitle = parsed.target_title || '';
        // 모든 텍스트를 하나의 문자열로 결합
        jobDescription = [targetTitle, ...keywords, ...phrases].join(' ');
      } catch (e) {
        // JSON 파싱 실패 시 원본 사용
        console.error('Failed to parse jobDescription JSON:', e);
      }
    }

    if (!resume || !jobDescription) {
      return res.status(400).json({ error: 'Missing required fields: resume, jobDescription' });
    }

    const result = await atsClient.getScore(resume, jobDescription);
    res.json(result);
  } catch (error: any) {
    console.error('Score error:', error);
    res.status(500).json({ error: error.message || 'Failed to score resume' });
  }
});

// PDF 생성
app.post('/generate-pdf', async (req: Request, res: Response) => {
  try {
    const { resume, companyName } = req.body;

    if (!resume || !companyName) {
      return res.status(400).json({ error: 'Missing required fields: resume, companyName' });
    }

    const result = await pdfService.generatePDF(resume, companyName);
    res.json(result);
  } catch (error: any) {
    console.error('PDF error:', error);
    res.status(500).json({ error: error.message || 'Failed to generate PDF' });
  }
});

// 이력서 재작성
app.post('/rewrite-resume', async (req: Request, res: Response) => {
  try {
    const { resume, jobDescription, strategy = 'STANDARD' } = req.body;

    if (!resume || !jobDescription) {
      return res.status(400).json({ error: 'Missing required fields: resume, jobDescription' });
    }

    const result = await deepSeekClient.rewriteResume(resume, jobDescription, strategy);
    res.json({ optimizedResume: result });
  } catch (error: any) {
    console.error('Rewrite error:', error);
    res.status(500).json({ error: error.message || 'Failed to rewrite resume' });
  }
});

// 전체 최적화 (재작성 + 점수 측정 + PDF 생성)
app.post('/optimize-resume', async (req: Request, res: Response) => {
  try {
    const { jobDescription, companyName, options } = req.body;

    if (!jobDescription || !companyName) {
      return res.status(400).json({ error: 'Missing required fields: jobDescription, companyName' });
    }

    const result = await optimizerService.optimize(jobDescription, companyName, options);
    res.json(result);
  } catch (error: any) {
    console.error('Optimize error:', error);
    res.status(500).json({ error: error.message || 'Failed to optimize resume' });
  }
});

// 서버 시작
app.listen(config.port, '0.0.0.0', () => {
  console.log(`Resume Optimizer Service started on port ${config.port}`);
});

export default app;
