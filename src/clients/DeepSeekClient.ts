import { config } from '../config';

export class DeepSeekClient {
  private apiKey: string;
  private model: string;
  private apiUrl: string = 'https://api.deepseek.com/v1/chat/completions';
  private timeout: number = 30000;
  private maxRetries: number = 2;

  constructor() {
    this.apiKey = config.deepseekApiKey;
    this.model = config.deepseekModel;
  }

  async analyzeJobDescription(jobDescription: string): Promise<any> {
    const system = `You are a job description analyzer. Analyze the job description and extract:
1. Target job title
2. Required skills (list)
3. Preferred skills (list)
4. Experience level (entry/mid/senior)
5. Key keywords (list)

Return as JSON.`;

    const user = `Job Description:\n${jobDescription}`;

    return this.callDeepSeek(system, user, 0.3, true);
  }

  async getCoachingStrategy(currentScore: number, history: number[]): Promise<string> {
    const system = `You are an AI career coach. Based on the resume score history, recommend a strategy:
- "STANDARD": Score is improving steadily
- "STRUCTURE_PIVOT": Score is stagnant, needs major restructuring

Return ONLY the strategy name as JSON: {"strategy": "STANDARD" or "STRUCTURE_PIVOT"}`;

    const user = `Current score: ${currentScore}\nScore history: ${JSON.stringify(history)}`;

    const result = await this.callDeepSeek(system, user, 0.5, true);
    try {
      const parsed = JSON.parse(result);
      return parsed.strategy || 'STANDARD';
    } catch {
      return 'STANDARD';
    }
  }

  async rewriteResume(
    resume: string,
    jobDescription: string,
    strategy: string = 'STANDARD'
  ): Promise<string> {
    let systemPrompt: string;

    if (strategy === 'INITIALIZE' || strategy === 'STANDARD') {
      systemPrompt = `You are a professional resume writer. Rewrite the resume to better match the job description.
Focus on:
1. Using keywords from the job description
2. Highlighting relevant accomplishments
3. Keeping it concise (max 650 words)
4. Using action verbs

Return ONLY the rewritten resume text, no explanations.`;
    } else if (strategy === 'STRUCTURE_PIVOT') {
      systemPrompt = `You are a professional resume writer. The current resume is not getting good scores.
MAJORLY RESTRUCTURE the resume:
1. Completely reorganize the content
2. Focus on different achievements
3. Use different phrasing and keywords
4. Consider a different format

Return ONLY the rewritten resume text, no explanations.`;
    } else {
      systemPrompt = `You are a professional resume writer. Rewrite the resume to better match the job description.`;
    }

    const user = `Job Description:\n${jobDescription}\n\nCurrent Resume:\n${resume}`;

    return this.callDeepSeek(systemPrompt, user, 0.7, false);
  }

  private async callDeepSeek(
    system: string,
    user: string,
    temperature: number,
    jsonMode: boolean
  ): Promise<string> {
    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= this.maxRetries; attempt++) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), this.timeout);

        const response = await fetch(this.apiUrl, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: this.model,
            temperature: temperature,
            messages: [
              { role: 'system', content: system },
              { role: 'user', content: user },
            ],
            ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
          }),
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
          const errorText = await response.text();
          throw new Error(`DeepSeek API error: ${response.status} - ${errorText}`);
        }

        const data: any = await response.json();
        return data.choices[0].message.content;
      } catch (error: any) {
        lastError = error;
        console.error(`DeepSeek API attempt ${attempt} failed:`, error.message);

        if (attempt < this.maxRetries) {
          await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
        }
      }
    }

    throw lastError || new Error('DeepSeek API failed');
  }

  async healthCheck(): Promise<boolean> {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);

      const response = await fetch(this.apiUrl, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: this.model,
          messages: [{ role: 'user', content: 'hi' }],
          max_tokens: 1,
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      return response.ok;
    } catch {
      return false;
    }
  }
}
