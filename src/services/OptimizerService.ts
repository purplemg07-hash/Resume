import { DeepSeekClient } from '../clients/DeepSeekClient';
import { ATSClient, ATSScoreResult } from '../clients/ATSClient';
import { PDFService } from './PDFService';
import { readBaseResume } from '../utils/fileUtils';

export interface OptimizeOptions {
  minScore?: number;
  maxWords?: number;
  maxLoops?: number;
}

export interface OptimizeResult {
  optimizedResume: string;
  score: number;
  matchedKeywords: string[];
  missingKeywords: string[];
  iterations: number;
  pdfPath?: string;
}

export class OptimizerService {
  private deepSeekClient: DeepSeekClient;
  private atsClient: ATSClient;
  private pdfService: PDFService;

  constructor(
    deepSeekClient: DeepSeekClient,
    atsClient: ATSClient,
    pdfService: PDFService
  ) {
    this.deepSeekClient = deepSeekClient;
    this.atsClient = atsClient;
    this.pdfService = pdfService;
  }

  async optimize(
    jobDescription: string,
    companyName: string,
    options: OptimizeOptions = {}
  ): Promise<OptimizeResult> {
    const minScore = options.minScore || 90;
    const maxWords = options.maxWords || 650;
    const maxLoops = options.maxLoops || 7;

    // 기본 이력서 읽기
    const baseResume = await readBaseResume();

    // 초기 재작성
    let currentResume = await this.deepSeekClient.rewriteResume(
      baseResume,
      jobDescription,
      'INITIALIZE'
    );

    const scoreHistory: number[] = [];
    let iterations = 0;

    // 최적화 루프
    while (iterations < maxLoops) {
      iterations++;

      // 점수 측정
      const scoreResult: ATSScoreResult = await this.atsClient.getScore(
        currentResume,
        jobDescription
      );

      const currentScore = scoreResult.atsScore ?? 0;
      scoreHistory.push(currentScore);

      // 조기 종료 조건
      if (currentScore >= minScore) {
        console.log(`Target score ${minScore} reached: ${currentScore}`);
        break;
      }

      if (currentScore >= 75 && scoreResult.wordCount <= maxWords) {
        console.log(`Acceptable score ${currentScore} with ${scoreResult.wordCount} words`);
        break;
      }

      // 전략 결정
      const strategy = await this.deepSeekClient.getCoachingStrategy(
        currentScore,
        scoreHistory
      );

      // 이력서 재작성
      currentResume = await this.deepSeekClient.rewriteResume(
        currentResume,
        jobDescription,
        strategy
      );

      console.log(`Iteration ${iterations}: Score ${currentScore}, Strategy: ${strategy}`);
    }

    // 최종 점수 측정
    const finalResult = await this.atsClient.getScore(currentResume, jobDescription);

    // PDF 생성
    let pdfPath: string | undefined;
    try {
      const pdfResult = await this.pdfService.generatePDF(currentResume, companyName);
      pdfPath = pdfResult.filePath;
    } catch (error) {
      console.error('PDF generation failed:', error);
    }

    return {
      optimizedResume: currentResume,
      score: finalResult.atsScore ?? 0,
      matchedKeywords: finalResult.matchedKeywords,
      missingKeywords: finalResult.missingKeywords,
      iterations,
      pdfPath,
    };
  }
}
