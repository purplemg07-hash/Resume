// ATSClient 단위 테스트
import { ATSClient } from '../../src/clients/ATSClient';

// fetch를 모킹(mock)한다
const mockFetch = jest.fn();
global.fetch = mockFetch as any;

describe('ATSClient', () => {
  let client: ATSClient;

  beforeEach(() => {
    mockFetch.mockClear();
    client = new ATSClient();
  });

  describe('getScore', () => {
    it('정상 응답 시 점수 결과를 반환해야 한다', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          score: 85,
          matched_keywords: ['python', 'react'],
          missing_keywords: ['docker'],
          word_count: 300,
        }),
      });

      const result = await client.getScore('test resume', 'test job');

      expect(result.atsScore).toBe(85);
      expect(result.matchedKeywords).toEqual(['python', 'react']);
      expect(result.missingKeywords).toEqual(['docker']);
      expect(result.wordCount).toBe(300);
    });

    it('대안 필드명(ats_score, matched, missing)도 처리해야 한다', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          ats_score: 70,
          matched: ['java'],
          missing: ['kubernetes'],
        }),
      });

      const result = await client.getScore('test resume', 'test job');

      expect(result.atsScore).toBe(70);
      expect(result.matchedKeywords).toEqual(['java']);
      expect(result.missingKeywords).toEqual(['kubernetes']);
    });

    it('422 응답 시 null 점수와 에러를 반환해야 한다', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 422,
        text: async () => 'Validation error',
      });

      const result = await client.getScore('test resume', 'test job');

      expect(result.atsScore).toBeNull();
      expect(result.matchedKeywords).toEqual([]);
      expect(result.missingKeywords).toEqual([]);
      expect(result.error).toBe('ATS_API_UNAVAILABLE');
    });

    it('모든 재시도 실패 시 null 점수와 에러를 반환해야 한다', async () => {
      mockFetch.mockRejectedValue(new Error('Network error'));

      const result = await client.getScore('short resume', 'test job');

      expect(result.atsScore).toBeNull();
      expect(result.matchedKeywords).toEqual([]);
      expect(result.wordCount).toBe(2); // 'short resume' -> 2단어
      expect(result.error).toBe('ATS_API_UNAVAILABLE');
    });

    it('재시도 시 최대 3번까지 시도해야 한다', async () => {
      mockFetch
        .mockRejectedValueOnce(new Error('fail 1'))
        .mockRejectedValueOnce(new Error('fail 2'))
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ score: 50, matched_keywords: [], missing_keywords: [] }),
        });

      const result = await client.getScore('test', 'test');

      expect(mockFetch).toHaveBeenCalledTimes(3);
      expect(result.atsScore).toBe(50);
    });
  });

  describe('healthCheck', () => {
    it('API가 정상이면 true를 반환해야 한다', async () => {
      mockFetch.mockResolvedValueOnce({ ok: true, status: 200 });

      const result = await client.healthCheck();
      expect(result).toBe(true);
    });

    it('422 응답도 healthy로 취급해야 한다', async () => {
      mockFetch.mockResolvedValueOnce({ ok: false, status: 422 });

      const result = await client.healthCheck();
      expect(result).toBe(true);
    });

    it('네트워크 오류 시 false를 반환해야 한다', async () => {
      mockFetch.mockRejectedValueOnce(new Error('Connection refused'));

      const result = await client.healthCheck();
      expect(result).toBe(false);
    });
  });
});
