// healthCheck 단위 테스트
import { healthCheck } from '../../src/utils/healthCheck';
import { ATSClient } from '../../src/clients/ATSClient';
import { DeepSeekClient } from '../../src/clients/DeepSeekClient';

describe('healthCheck', () => {
  let mockAtsClient: jest.Mocked<ATSClient>;
  let mockDeepSeekClient: jest.Mocked<DeepSeekClient>;

  beforeEach(() => {
    mockAtsClient = {
      healthCheck: jest.fn(),
      getScore: jest.fn(),
    } as any;
    mockDeepSeekClient = {
      healthCheck: jest.fn(),
      rewriteResume: jest.fn(),
      analyzeJobDescription: jest.fn(),
      getCoachingStrategy: jest.fn(),
    } as any;
  });

  it('두 서비스 모두 정상이면 ok를 반환해야 한다', async () => {
    mockAtsClient.healthCheck.mockResolvedValue(true);
    mockDeepSeekClient.healthCheck.mockResolvedValue(true);

    const result = await healthCheck(mockAtsClient, mockDeepSeekClient);

    expect(result.status).toBe('ok');
    expect(result.services.ats.status).toBe('healthy');
    expect(result.services.deepseek.status).toBe('healthy');
    expect(result.timestamp).toBeDefined();
  });

  it('ATS만 정상이면 ok를 반환해야 한다 (OR 조건)', async () => {
    mockAtsClient.healthCheck.mockResolvedValue(true);
    mockDeepSeekClient.healthCheck.mockResolvedValue(false);

    const result = await healthCheck(mockAtsClient, mockDeepSeekClient);

    expect(result.status).toBe('ok');
    expect(result.services.ats.status).toBe('healthy');
    expect(result.services.deepseek.status).toBe('unhealthy');
  });

  it('DeepSeek만 정상이면 ok를 반환해야 한다', async () => {
    mockAtsClient.healthCheck.mockResolvedValue(false);
    mockDeepSeekClient.healthCheck.mockResolvedValue(true);

    const result = await healthCheck(mockAtsClient, mockDeepSeekClient);

    expect(result.status).toBe('ok');
  });

  it('두 서비스 모두 실패하면 degraded를 반환해야 한다', async () => {
    mockAtsClient.healthCheck.mockResolvedValue(false);
    mockDeepSeekClient.healthCheck.mockResolvedValue(false);

    const result = await healthCheck(mockAtsClient, mockDeepSeekClient);

    expect(result.status).toBe('degraded');
    expect(result.services.ats.status).toBe('unhealthy');
    expect(result.services.deepseek.status).toBe('unhealthy');
  });
});
