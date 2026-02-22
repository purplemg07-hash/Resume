import { config } from '../config';

export interface ATSScoreResult {
  atsScore: number | null;
  matchedKeywords: string[];
  missingKeywords: string[];
  wordCount: number;
  error?: string;
}

export class ATSClient {
  private apiUrl: string;
  private timeout: number = 20000;
  private maxRetries: number = 3;

  constructor() {
    this.apiUrl = config.atsApiUrl;
  }

  async getScore(resume: string, jobDescription: string): Promise<ATSScoreResult> {
    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= this.maxRetries; attempt++) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), this.timeout);

        const response = await fetch(`${this.apiUrl}/api/v1/score`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            resume_text: resume,
            job_description: jobDescription,
          }),
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
          const errorText = await response.text();
          // 422는 유효성 에러이지만 서비스가 운영 중임
          if (response.status === 422) {
            return {
              atsScore: null,
              matchedKeywords: [],
              missingKeywords: [],
              wordCount: resume.split(/\s+/).length,
              error: 'ATS_API_UNAVAILABLE',
            };
          }
          throw new Error(`ATS API error: ${response.status} - ${errorText}`);
        }

        const data: any = await response.json();
        return {
          atsScore: data.score || data.ats_score || 0,
          matchedKeywords: data.matched_keywords || data.matched || [],
          missingKeywords: data.missing_keywords || data.missing || [],
          wordCount: data.word_count || resume.split(/\s+/).length,
        };
      } catch (error: any) {
        lastError = error;
        console.error(`ATS API attempt ${attempt} failed:`, error.message);

        if (attempt < this.maxRetries) {
          // Exponential backoff
          await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
        }
      }
    }

    // 모든 재시도 실패 시
    console.error('ATS API all retries failed:', lastError);
    return {
      atsScore: null,
      matchedKeywords: [],
      missingKeywords: [],
      wordCount: resume.split(/\s+/).length,
      error: 'ATS_API_UNAVAILABLE',
    };
  }

  async healthCheck(): Promise<boolean> {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);

      const response = await fetch(`${this.apiUrl}/health`, {
        method: 'GET',
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      return response.ok;
    } catch {
      return false;
    }
  }
}
