import dotenv from 'dotenv';

dotenv.config();

// 필수 환경변수 검증
const requiredEnvVars = ['DEEPSEEK_API_KEY'];
const missingEnvVars = requiredEnvVars.filter(key => !process.env[key]);

if (missingEnvVars.length > 0) {
  console.error(`Missing required environment variables: ${missingEnvVars.join(', ')}`);
  process.exit(1);
}

export const config = {
  port: parseInt(process.env.PORT || '3002', 10),
  deepseekApiKey: process.env.DEEPSEEK_API_KEY || '',
  deepseekModel: process.env.DEEPSEEK_MODEL || 'deepseek-chat',
  atsApiUrl: process.env.ATS_API_URL || 'http://host.docker.internal:8003',
  baseResumePath: process.env.BASE_RESUME_PATH || '/app/data/base-resume.txt',
  outputResumeDir: process.env.OUTPUT_RESUME_DIR || '/app/data/resume',
  baseUrl: process.env.BASE_URL || 'https://resumeoptimizer.purplemg.cc'
};
