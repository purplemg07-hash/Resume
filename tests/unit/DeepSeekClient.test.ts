// DeepSeekClient 단위 테스트
import { DeepSeekClient } from '../../src/clients/DeepSeekClient';

const mockFetch = jest.fn();
global.fetch = mockFetch as any;

describe('DeepSeekClient', () => {
  let client: DeepSeekClient;

  beforeEach(() => {
    mockFetch.mockClear();
    client = new DeepSeekClient();
  });

  // DeepSeek API 정상 응답 헬퍼
  function mockDeepSeekResponse(content: string) {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        choices: [{ message: { content } }],
      }),
    });
  }

  describe('rewriteResume', () => {
    it('STANDARD 전략으로 이력서를 재작성해야 한다', async () => {
      mockDeepSeekResponse('Optimized resume text here');

      const result = await client.rewriteResume('my resume', 'job desc', 'STANDARD');

      expect(result).toBe('Optimized resume text here');
      expect(mockFetch).toHaveBeenCalledTimes(1);

      // 요청 바디 확인
      const callBody = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(callBody.model).toBeDefined();
      expect(callBody.messages).toHaveLength(2);
      expect(callBody.temperature).toBe(0.7);
    });

    it('STRUCTURE_PIVOT 전략도 동작해야 한다', async () => {
      mockDeepSeekResponse('Restructured resume');

      const result = await client.rewriteResume('resume', 'job', 'STRUCTURE_PIVOT');

      expect(result).toBe('Restructured resume');
    });

    it('INITIALIZE 전략도 동작해야 한다', async () => {
      mockDeepSeekResponse('Initial resume');

      const result = await client.rewriteResume('resume', 'job', 'INITIALIZE');

      expect(result).toBe('Initial resume');
    });

    it('API 실패 시 에러를 던져야 한다', async () => {
      mockFetch.mockRejectedValue(new Error('API timeout'));

      await expect(
        client.rewriteResume('resume', 'job', 'STANDARD')
      ).rejects.toThrow();
    });
  });

  describe('analyzeJobDescription', () => {
    it('채용공고 분석 결과를 반환해야 한다', async () => {
      const analysisResult = JSON.stringify({
        title: 'Software Engineer',
        required_skills: ['Python', 'React'],
      });
      mockDeepSeekResponse(analysisResult);

      const result = await client.analyzeJobDescription('Looking for a Python developer');

      expect(result).toBe(analysisResult);
    });
  });

  describe('getCoachingStrategy', () => {
    it('JSON 응답에서 전략을 추출해야 한다', async () => {
      mockDeepSeekResponse('{"strategy": "STRUCTURE_PIVOT"}');

      const result = await client.getCoachingStrategy(45, [30, 35, 40, 45]);

      expect(result).toBe('STRUCTURE_PIVOT');
    });

    it('파싱 실패 시 STANDARD를 반환해야 한다', async () => {
      mockDeepSeekResponse('invalid json');

      const result = await client.getCoachingStrategy(50, [50]);

      expect(result).toBe('STANDARD');
    });
  });

  describe('healthCheck', () => {
    it('정상 응답 시 true를 반환해야 한다', async () => {
      mockFetch.mockResolvedValueOnce({ ok: true });

      const result = await client.healthCheck();
      expect(result).toBe(true);
    });

    it('실패 시 false를 반환해야 한다', async () => {
      mockFetch.mockRejectedValueOnce(new Error('timeout'));

      const result = await client.healthCheck();
      expect(result).toBe(false);
    });
  });
});
