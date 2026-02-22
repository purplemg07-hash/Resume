import * as fs from 'fs';
import * as path from 'path';
import { config } from '../config';

export function sanitizeFileName(name: string): string {
  // Windows에서 사용할 수 없는 문자 제거
  return name.replace(/[<>:"/\\|?*]/g, '').replace(/\s+/g, '_');
}

export async function readBaseResume(): Promise<string> {
  const resumePath = config.baseResumePath;

  if (!fs.existsSync(resumePath)) {
    // 기본 이력서 템플릿 반환
    return `Your Name
Job Title
Email: your.email@example.com | Phone: (123) 456-7890

SUMMARY
Experienced professional with skills in...

EXPERIENCE
Company Name - Job Title
January 2020 - Present
- Achievement 1
- Achievement 2

EDUCATION
Bachelor's Degree - University Name
Graduation Year

SKILLS
Skill 1, Skill 2, Skill 3`;
  }

  return fs.readFileSync(resumePath, 'utf-8');
}

export function generateResumeFileName(companyName: string): string {
  const sanitized = sanitizeFileName(companyName);
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `Resume_${sanitized}_${date}.pdf`;
}

export function getResumeOutputPath(fileName: string): string {
  const dir = config.outputResumeDir;

  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  return path.join(dir, fileName);
}
