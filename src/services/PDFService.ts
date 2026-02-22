import * as fs from 'fs';
import * as path from 'path';
import { config } from '../config';
import PdfPrinter from 'pdfmake';
import { parseResumeText, ParsedResume } from '../utils/textParser';

// pdfmake 타입 정의
type TDocumentDefinitions = any;
type TFont = any;

export interface PDFResult {
  success: boolean;
  filePath: string;
  downloadUrl?: string;
  fileName: string;
  createdAt: string;
}

// 회사 우선순위 목록 (정확한 순서)
// 1. PINNACLE FIN AI / PURPLE MANAGEMENT -> 2. PRINCETON REVIEW -> 3. ALIXPARTNERS -> 4. JEFFERIES
// 정확하게 먼저 매칭해야 함 (부분 매칭 문제 해결)
const COMPANY_PRIORITY = [
  { keyword: 'PINNACLE', priority: 1 },
  { keyword: 'PURPLE MANAGEMENT', priority: 1 },  // Pinnacle과 동일한 우선순위
  { keyword: 'MARGIN KINETICS', priority: 1 },  // Pinnacle과 동일한 우선순위
  { keyword: 'PRINCETON REVIEW', priority: 2 },
  { keyword: 'TUTOR.COM', priority: 2 },  // Princeton Review와 동일한 우선순위
  { keyword: 'ALIXPARTNERS', priority: 3 },
  { keyword: 'ALIX', priority: 3 },  // ALIXPARTNERS와 동일한 우선순위
  { keyword: 'JEFFERIES', priority: 4 },
];

export class PDFService {
  private fontPath: string = '/app/fonts/times-new-roman.ttf';
  private defaultFont: string = 'TimesNewRoman';
  private printer: PdfPrinter | null = null;
  private baseUrl: string = process.env.BASE_URL || 'https://resumeoptimizer.purplemg.cc';

  constructor() {
    this.initPrinter();
  }

  private initPrinter(): void {
    try {
      let fontPath = this.fontPath;
      if (!fs.existsSync(fontPath)) {
        const altPaths = [
          '/app/fonts/times-new-roman.ttf',
          './fonts/times-new-roman.ttf',
          path.join(process.cwd(), 'fonts', 'times-new-roman.ttf')
        ];
        for (const p of altPaths) {
          if (fs.existsSync(p)) {
            fontPath = p;
            break;
          }
        }
      }

      // Reference fine-tuning: 모든 폰트 타입 로드 시도
      const getFontPath = (name: string): string => {
        const fullPath = fontPath.replace('times-new-roman', name);
        return fs.existsSync(fullPath) ? fullPath : fontPath;
      };

      const fonts: { [key: string]: TFont } = {
        [this.defaultFont]: {
          normal: getFontPath('times-new-roman'),
          bold: getFontPath('times-new-roman-bold'),
          italics: getFontPath('times-new-roman-italic'),
          bolditalics: getFontPath('times-new-roman-bold-italic')
        }
      };

      this.printer = new PdfPrinter(fonts);
    } catch (error) {
      console.error('PDF printer 초기화 실패:', error);
      // Helvetica 폴백
      const fonts: { [key: string]: TFont } = {
        Helvetica: {
          normal: 'Helvetica',
          bold: 'Helvetica-Bold',
          italics: 'Helvetica-Oblique',
          bolditalics: 'Helvetica-BoldOblique'
        }
      };
      this.printer = new PdfPrinter(fonts);
      this.defaultFont = 'Helvetica';
    }
  }

  async generatePDF(resumeText: string, companyName: string): Promise<PDFResult> {
    // 이력서 텍스트에서 이름 파싱
    const parsed = parseResumeText(resumeText);

    // 이름 추출: parsed.name을 우선 사용하고, 없을 경우 첫 줄에서 추출
    // 그 후 Proper Case로 변환 (각 단어의 첫 글자만 대문자로)
    let name: string;
    if (parsed.name) {
      // 이미 추출된 이름이 있으면 Proper Case로 변환
      name = parsed.name.split(/\s+/).map(word =>
        word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
      ).join('_');
    } else {
      // parsed.name이 없으면 첫 줄에서 추출 시도
      const firstLine = resumeText.split('\n')[0]?.trim() || '';
      const nameMatch = firstLine.match(/^([A-Za-z]+)\s+([A-Za-z]+)$/i);
      if (nameMatch) {
        const firstName = nameMatch[1].charAt(0).toUpperCase() + nameMatch[1].slice(1).toLowerCase();
        const lastName = nameMatch[2].charAt(0).toUpperCase() + nameMatch[2].slice(1).toLowerCase();
        name = `${firstName}_${lastName}`;
      } else {
        name = 'Unknown';
      }
    }

    // 회사명의 공백을 밑줄로 변환하고 영문/숫자만 허용 (예: "Atlas Search" -> "Atlas_Search")
    const sanitizedCompany = companyName.replace(/[^a-zA-Z0-9\s]/g, '').replace(/\s+/g, '_');

    // 파일명: Resume_{이름}_{회사명}.pdf (날짜 제거)
    const fileName = `Resume_${name}_${sanitizedCompany}.pdf`;
    const outputPath = path.join(config.outputResumeDir, fileName);

    if (!fs.existsSync(config.outputResumeDir)) {
      fs.mkdirSync(config.outputResumeDir, { recursive: true });
    }

    // Reference 파서 사용 (이름 추출은 이미 위에서 수행됨)
    const docDefinition = this.createDocDefinition(parsed);
    const pdfBuffer = await this.renderPDF(docDefinition);

    fs.writeFileSync(outputPath, pdfBuffer);

    const downloadUrl = `${this.baseUrl}/downloads/${fileName}`;

    return {
      success: true,
      filePath: fileName,
      downloadUrl: downloadUrl,
      fileName: fileName,
      createdAt: new Date().toISOString(),
    };
  }

  // Reference fine-tuning: textParser의 ParsedResume 사용
  private createDocDefinition(parsed: ParsedResume): TDocumentDefinitions {
    const content: any[] = [];

    // 이름 (15.5pt bold, center)
    if (parsed.name) {
      content.push({
        text: parsed.name,
        fontSize: 15.5,
        bold: true,
        alignment: 'center',
        margin: [0, 0, 0, 3],
      });
    }

    // 제목 (12pt, center)
    if (parsed.title) {
      content.push({
        text: parsed.title,
        fontSize: 12,
        alignment: 'center',
        margin: [0, 0, 0, 3],
      });
    }

    // 연락처 (10pt, center, | 구분자) - Reference textParser 파싱 결과 사용
    if (parsed.contact) {
      const contactParts: string[] = [];
      if (parsed.contact.location) {
        contactParts.push(parsed.contact.location.replace(/, USA$/i, '').trim());
      }
      if (parsed.contact.phone) {
        contactParts.push(parsed.contact.phone);
      }
      if (parsed.contact.email) {
        contactParts.push(parsed.contact.email);
      }
      if (parsed.contact.linkedin) {
        contactParts.push(parsed.contact.linkedin.replace(/^linkedin:\s*/i, '').trim());
      }
      if (contactParts.length > 0) {
        content.push({
          text: contactParts.join(' | '),
          fontSize: 10,
          alignment: 'center',
          margin: [0, 0, 0, 3],
        });
      }
    }

    // 섹션 순서: Summary -> Experience -> Skills -> Education
    const sectionOrder = ['SUMMARY', 'EXPERIENCE', 'SKILLS', 'EDUCATION'];

    // Summary
    if (parsed.summary && parsed.summary.length > 0) {
      content.push({
        text: 'SUMMARY',
        fontSize: 11.5,
        bold: true,
        margin: [0, 8, 0, 3],
      });
      for (const para of parsed.summary) {
        content.push({
          text: para,
          fontSize: 10,
          margin: [0, 0, 0, 1],
        });
      }
    }

    // Experience - Reference fine-tuning: 우선순위 정렬
    if (parsed.experience && parsed.experience.length > 0) {
      content.push({
        text: 'EXPERIENCE',
        fontSize: 11.5,
        bold: true,
        margin: [0, 8, 0, 3],
      });

      // 우선순위 + 최근순 정렬
      const sortedExp = this.sortExperiences(parsed.experience);

      for (const exp of sortedExp) {
        // "Company – Title" 형식
        const companyTitle = exp.title && exp.title.trim()
          ? `${exp.company} – ${exp.title}`
          : exp.company;
        content.push({
          text: companyTitle,
          fontSize: 10,
          bold: true,
          margin: [0, 4, 0, 1],
        });

        // 날짜와 위치
        let dateLocation = '';
        if (exp.dates) {
          dateLocation = exp.dates;
          if (exp.location) {
            dateLocation += ` | ${exp.location}`;
          }
        } else if (exp.location) {
          dateLocation = exp.location;
        }

        if (dateLocation) {
          content.push({
            text: dateLocation,
            fontSize: 10,
            italics: true,
            margin: [0, 0, 0, 2],
          });
        } else {
          content.push({ text: '', margin: [0, 0, 0, 3] });
        }

        // Bullet points (최대 8개)
        const bullets = exp.bullets ? exp.bullets.slice(0, 8) : [];
        for (const bullet of bullets) {
          content.push({
            columns: [
              { width: 10, text: '•', margin: [0, 1.5, 0, 0] },
              { width: '*', text: bullet }
            ],
            columnGap: 2,
            fontSize: 10,
            margin: [12, 0.5, 0, 0],
          });
        }
      }
    }

    // Skills - Reference: 쉼표 또는 불릿
    if (parsed.skills && parsed.skills.length > 0) {
      content.push({
        text: 'SKILLS',
        fontSize: 11.5,
        bold: true,
        margin: [0, 8, 0, 3],
      });

      // 불릿과 인라인 분리
      const bulletSkills = parsed.skills.filter(s => typeof s !== 'string' && (s as any).isBullet);
      const inlineSkills = parsed.skills.filter(s => typeof s === 'string' || !(s as any).isBullet);

      // 인라인 스킬
      if (inlineSkills.length > 0) {
        const skillTexts = inlineSkills.map(s => typeof s === 'string' ? s : s.content);
        content.push({
          text: skillTexts.join(', '),
          fontSize: 10,
          margin: [0, 0, 0, 2],
        });
      }

      // 불릿 스킬
      for (const skill of bulletSkills) {
        const skillContent = (skill as any).content;
        content.push({
          columns: [
            { width: 10, text: '•', margin: [0, 1.5, 0, 0] },
            { width: '*', text: skillContent }
          ],
          columnGap: 2,
          fontSize: 10,
          margin: [12, 0.5, 0, 0],
        });
      }
    }

    // Education
    if (parsed.education && parsed.education.length > 0) {
      content.push({
        text: 'EDUCATION',
        fontSize: 11.5,
        bold: true,
        margin: [0, 8, 0, 3],
      });

      for (const edu of parsed.education) {
        let eduLine = edu.school;
        if (edu.degree) {
          eduLine += ` – ${edu.degree}`;
        }
        if (edu.dates) {
          eduLine += ` – ${edu.dates}`;
        }
        content.push({
          text: eduLine,
          fontSize: 10,
          margin: [0, 0, 0, 2],
        });
      }
    }

    // Reference fine-tuning: pageSize, margins, lineHeight
    return {
      content,
      pageSize: 'LETTER',
      pageMargins: [25, 25, 25, 25],
      defaultStyle: {
        font: this.defaultFont,
        fontSize: 10,
        lineHeight: 1.0,
        color: '#000000',
      },
      styles: {
        name: {
          fontSize: 15.5,
          bold: true,
          alignment: 'center',
          margin: [0, 0, 0, 3],
        },
        title: {
          fontSize: 12,
          alignment: 'center',
          margin: [0, 0, 0, 3],
        },
        contact: {
          fontSize: 10,
          alignment: 'center',
          margin: [0, 0, 0, 3],
        },
        sectionHeader: {
          fontSize: 11.5,
          bold: true,
          margin: [0, 8, 0, 3],
        },
        body: {
          fontSize: 10,
          lineHeight: 1.0,
        },
      },
    };
  }

  // 우선순위 순서대로 정렬 (priority 값이 낮은 순서 = 높은 우선순위)
  private sortExperiences(experiences: ParsedResume['experience']): ParsedResume['experience'] {
    const MAX_ROLES = 4;

    // 각 경험에 우선순위 인덱스 할당
    const experiencesWithPriority = experiences.map((exp, index) => {
      const companyUpper = exp.company.toUpperCase();

      // 정확하게 매칭: 먼저 전체 이름으로 찾고, 없으면 부분 매칭
      let foundPriority = 999;

      // 정확한 순서대로 매칭 (긴 키워드부터 매칭해야 함)
      for (const cp of COMPANY_PRIORITY) {
        if (companyUpper === cp.keyword ||
            companyUpper.includes(cp.keyword + ' ') ||
            companyUpper.includes(' ' + cp.keyword) ||
            companyUpper.includes(' ' + cp.keyword + ' ') ||
            companyUpper.startsWith(cp.keyword) ||
            companyUpper.endsWith(cp.keyword)) {
          foundPriority = cp.priority;
          break;  // 첫 번째로 매칭된 우선순위를 사용
        }
      }

      // Debug 로그
      console.log(`[SortDebug] Company: "${exp.company}" -> priority: ${foundPriority}`);

      return {
        exp,
        priorityIndex: foundPriority,
        originalIndex: index  // 원래 순서 보존용
      };
    });

    // 우선순위 인덱스 순으로 정렬 (낮은 숫자가 먼저)
    experiencesWithPriority.sort((a, b) => {
      // 둘 다 우선순위가 있으면 우선순위 순서
      if (a.priorityIndex !== 999 && b.priorityIndex !== 999) {
        return a.priorityIndex - b.priorityIndex;
      }
      // 하나만 우선순위면 우선순위 있는 것 먼저
      if (a.priorityIndex !== 999) return -1;
      if (b.priorityIndex !== 999) return 1;
      // 둘 다 우선순위 없으면 원래 순서
      return a.originalIndex - b.originalIndex;
    });

    // 상위 MAX_ROLES개만 반환
    return experiencesWithPriority.slice(0, MAX_ROLES).map(item => item.exp);
  }

  private renderPDF(docDefinition: TDocumentDefinitions): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      if (!this.printer) {
        reject(new Error('PDF printer가 초기화되지 않았습니다'));
        return;
      }

      try {
        const pdfDoc = this.printer.createPdfKitDocument(docDefinition);
        const chunks: Buffer[] = [];

        pdfDoc.on('data', (chunk: Buffer) => chunks.push(chunk));
        pdfDoc.on('end', () => resolve(Buffer.concat(chunks)));
        pdfDoc.on('error', reject);

        pdfDoc.end();
      } catch (error) {
        reject(error);
      }
    });
  }
}
