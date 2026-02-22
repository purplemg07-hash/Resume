import { ATSClient } from '../clients/ATSClient';
import { DeepSeekClient } from '../clients/DeepSeekClient';

export interface HealthStatus {
  status: string;
  timestamp: string;
  services: {
    ats: {
      status: string;
      message?: string;
    };
    deepseek: {
      status: string;
      message?: string;
    };
  };
}

export async function healthCheck(
  atsClient: ATSClient,
  deepSeekClient: DeepSeekClient
): Promise<HealthStatus> {
  const [atsHealth, deepseekHealth] = await Promise.all([
    atsClient.healthCheck(),
    deepSeekClient.healthCheck(),
  ]);

  const isHealthy = atsHealth || deepseekHealth;

  return {
    status: isHealthy ? 'ok' : 'degraded',
    timestamp: new Date().toISOString(),
    services: {
      ats: {
        status: atsHealth ? 'healthy' : 'unhealthy',
        message: atsHealth ? 'ATS API connected' : 'ATS API unavailable',
      },
      deepseek: {
        status: deepseekHealth ? 'healthy' : 'unhealthy',
        message: deepseekHealth ? 'DeepSeek API connected' : 'DeepSeek API unavailable',
      },
    },
  };
}
