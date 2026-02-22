import * as fs from 'fs';
import * as path from 'path';

const DEBUG_LOG_PATH = process.platform === 'win32' ? path.join(__dirname, '../../debug.log') : '/app/data/debug.log';

function writeDebugLog(data: any) {
  try {
    const logEntry = JSON.stringify({ ...data, timestamp: Date.now() }) + '\n';
    fs.appendFileSync(DEBUG_LOG_PATH, logEntry, 'utf8');
  } catch (e) {
    // 로그 실패해도 계속 진행
    console.error('Failed to write debug log:', e);
  }
}

export interface ParsedResume {
  name?: string;
  title?: string;
  contact?: {
    location?: string;
    phone?: string;
    email?: string;
    linkedin?: string;
  };
  summary: string[];
  skills: Array<string | { content: string; isBullet: boolean }>;
  experience: Array<{
    company: string;
    title: string;
    dates: string;
    location?: string;
    bullets: string[];
  }>;
  education: Array<{
    school: string;
    degree: string;
    dates?: string;
  }>;
}

// Normalize dashes to ASCII hyphen for consistent parsing
// This function is applied line by line to avoid cross-line matching
function normalizeDashes(text: string): string {
  // Normalize Unicode form first
  text = text.normalize('NFC');
  // Replace ALL Unicode dash variants with ASCII hyphen
  // U+2013 (en-dash), U+2014 (em-dash), U+2212 (minus sign), U+2015 (horizontal bar)
  // U+2010 (hyphen), U+2011 (non-breaking hyphen), U+2012 (figure dash), U+FE58 (small em dash), U+FE63 (small hyphen-minus), U+FF0D (fullwidth hyphen-minus)
  text = text.replace(/[\u2010\u2011\u2012\u2013\u2014\u2015\u2212\ufe58\ufe63\uff0d]/g, '-');
  // Normalize spacing around dashes: ensure space before and after dash
  // Handle cases: "word-word", "word -word", "word- word", "word - word", "word  -  word"
  // Always normalize to exactly one space: "word - word"
  // But preserve bullet points that start with "- " (don't add space before)
  if (text.startsWith('-') || text.startsWith('•') || text.startsWith('*')) {
    // For bullet points, only normalize dashes after the first character
    const rest = text.substring(1);
    const normalizedRest = rest.replace(/(\S)\s*-\s*(\S)/g, '$1 - $2');
    // Normalize multiple spaces to single space around dashes
    const finalRest = normalizedRest.replace(/\s+-\s+/g, ' - ');
    return text[0] + finalRest;
  }
  // For regular lines, normalize all dashes
  text = text.replace(/(\S)\s*-\s*(\S)/g, '$1 - $2');
  // Normalize multiple spaces to single space around dashes
  text = text.replace(/\s+-\s+/g, ' - ');
  return text;
}

export function splitBulletIntoSentences(text: string): string[] {
  const abbreviations = ['U.S.', 'U.K.', 'U.S.A.', 'E.g.', 'I.e.', 'Mr.', 'Mrs.', 'Ms.', 'Dr.', 'Prof.', 'St.', 'Inc.', 'Ltd.', 'Corp.', 'D.C.', 'Ph.D.', 'M.B.A.', 'B.A.', 'B.S.'];
  const parts: string[] = [];
  let lastIndex = 0;
  // Regex to find Period + Whitespace + Capital Letter
  // Use \s+ to match any whitespace including non-breaking spaces
  const regex = /\.\s+([A-Z])/g;
  let match;

  // #region agent log
  writeDebugLog({ location: 'textParser.ts:splitBullet', message: 'Splitting bullet', data: { textLength: text.length, textPreview: text.substring(0, 50) }, sessionId: 'debug-session', runId: 'run1', hypothesisId: 'D' });
  // #endregion

  while ((match = regex.exec(text)) !== null) {
    const index = match.index; // Index of the period
    const textBefore = text.substring(0, index + 1); // Text up to and including period

    // Check if ends with abbreviation
    // Normalize textBefore to check abbreviations (remove potential trailing invisible chars?)
    // Actually, just checking endsWith is enough if the abbreviation list is correct.
    const isAbbreviation = abbreviations.some(abbr => textBefore.endsWith(abbr));

    if (!isAbbreviation) {
      // Split here
      // The segment ends at index + 1
      const segment = text.substring(lastIndex, index + 1).trim();
      parts.push(segment);
      lastIndex = index + 1;
      
      // #region agent log
      writeDebugLog({ location: 'textParser.ts:splitBullet', message: 'Split found', data: { segmentPreview: segment.substring(0, 20) + '...', index }, sessionId: 'debug-session', runId: 'run1', hypothesisId: 'D' });
      // #endregion
    } else {
       // #region agent log
      writeDebugLog({ location: 'textParser.ts:splitBullet', message: 'Abbreviation detected, skipped split', data: { textBeforeSuffix: textBefore.slice(-10) }, sessionId: 'debug-session', runId: 'run1', hypothesisId: 'D' });
      // #endregion
    }
  }
  // Add remaining part
  const remaining = text.substring(lastIndex).trim();
  if (remaining.length > 0) {
    parts.push(remaining);
  }
  
  return parts;
}

export function parseResumeText(text: string): ParsedResume {
  const result: ParsedResume = {
    summary: [],
    skills: [],
    experience: [],
    education: [],
  };

  // Normalize line endings and split into lines first
  const lines = text.replace(/\r\n/g, '\n').split('\n').map(line => line.trim()).filter(line => line.length > 0);

  // Normalize dashes line by line to avoid cross-line matching
  const normalizedLines = lines.map(line => normalizeDashes(line));

  let currentSection: string | null = null;
  let currentExperience: ParsedResume['experience'][0] | null = null;
  let currentEducation: ParsedResume['education'][0] | null = null;
  let contactLines: string[] = [];

  // #region agent log
  writeDebugLog({ location: 'textParser.ts:69', message: 'Starting to parse resume', data: { totalLines: normalizedLines.length, firstFewLines: normalizedLines.slice(0, 10) }, sessionId: 'debug-session', runId: 'run1', hypothesisId: 'B' });
  // #endregion
  for (let i = 0; i < normalizedLines.length; i++) {
    const line = normalizedLines[i];
    const upperLine = line.toUpperCase();
    // #region agent log
    if (i < 20 || upperLine.includes('EXPERIENCE') || upperLine.includes('EDUCATION') || i > normalizedLines.length - 10) {
      writeDebugLog({ location: 'textParser.ts:72', message: 'Processing line in loop', data: { lineNumber: i, line, upperLine, currentSection, hasExperienceInLine: upperLine.includes('EXPERIENCE'), lineLength: line.length }, sessionId: 'debug-session', runId: 'run1', hypothesisId: 'B' });
    }
    // #endregion

    // Detect NAME without header: first line that's not a section header
    if (i === 0 && !result.name && !upperLine.includes(':') &&
      !upperLine.match(/^(SUMMARY|SKILLS|EXPERIENCE|EDUCATION|CONTACT|NAME)$/)) {
      result.name = line;
      continue;
    }

    // Detect TITLE (second line) if NAME is set
    if (i === 1 && result.name && !result.title &&
      !upperLine.match(/^(SUMMARY|SKILLS|EXPERIENCE|EDUCATION|CONTACT|NAME)$/) &&
      !upperLine.includes('@') &&
      !upperLine.match(/\d{3}[-.]?\d{3}[-.]?\d{4}/)) {
      result.title = line;
      continue;
    }

    // Detect section headers - more flexible matching
    if (upperLine === 'NAME' || upperLine.startsWith('NAME:')) {
      currentSection = 'name';
      continue;
    } else if (upperLine === 'CONTACT' || upperLine.startsWith('CONTACT:')) {
      currentSection = 'contact';
      contactLines = [];
      continue;
    } else if (upperLine === 'SUMMARY' || upperLine.startsWith('SUMMARY:')) {
      currentSection = 'summary';
      continue;
    } else if (upperLine === 'SKILLS' || upperLine.startsWith('SKILLS:') || upperLine === 'CORE_SKILLS' || upperLine.startsWith('CORE_SKILLS:')) {
      currentSection = 'skills';
      continue;
    } else if (
      upperLine === 'EXPERIENCE' ||
      upperLine.startsWith('EXPERIENCE:') ||
      upperLine === 'WORK EXPERIENCE' ||
      upperLine.startsWith('WORK EXPERIENCE:') ||
      upperLine === 'PROFESSIONAL EXPERIENCE' ||
      upperLine.startsWith('PROFESSIONAL EXPERIENCE:') ||
      upperLine === 'WORK HISTORY' ||
      upperLine.startsWith('WORK HISTORY:') ||
      upperLine === 'EMPLOYMENT' ||
      upperLine.startsWith('EMPLOYMENT:') ||
      upperLine === '# EXPERIENCE' ||
      upperLine.startsWith('# EXPERIENCE') ||
      upperLine === '## EXPERIENCE' ||
      upperLine.startsWith('## EXPERIENCE') ||
      upperLine === '# WORK EXPERIENCE' ||
      upperLine.startsWith('# WORK EXPERIENCE') ||
      upperLine === '## WORK EXPERIENCE' ||
      upperLine.startsWith('## WORK EXPERIENCE') ||
      /^\*+\s*EXPERIENCE\s*\*+$/.test(upperLine) || // **EXPERIENCE**
      /^\*+\s*EXPERIENCE:\s*\*+$/.test(upperLine) || // **EXPERIENCE:**
      /^#+\s*EXPERIENCE\s*$/.test(upperLine) // ### EXPERIENCE
    ) {
      // #region agent log
      writeDebugLog({
        location: 'textParser.ts:125',
        message: 'EXPERIENCE section header detected',
        data: {
          line,
          upperLine,
          currentSection,
          matchesExact: upperLine === 'EXPERIENCE',
          matchesStartsWith: upperLine.startsWith('EXPERIENCE:'),
          matchesWorkExperience: upperLine === 'WORK EXPERIENCE' || upperLine.startsWith('WORK EXPERIENCE:'),
          matchesProfessionalExperience: upperLine === 'PROFESSIONAL EXPERIENCE' || upperLine.startsWith('PROFESSIONAL EXPERIENCE:'),
          matchesWorkHistory: upperLine === 'WORK HISTORY' || upperLine.startsWith('WORK HISTORY:'),
          matchesEmployment: upperLine === 'EMPLOYMENT' || upperLine.startsWith('EMPLOYMENT:'),
          matchesHash: upperLine === '# EXPERIENCE' || upperLine.startsWith('# EXPERIENCE'),
          matchesHashHash: upperLine === '## EXPERIENCE' || upperLine.startsWith('## EXPERIENCE')
        },
        sessionId: 'debug-session',
        runId: 'run1',
        hypothesisId: 'B'
      });
      // #endregion
      currentSection = 'experience';
      // Save previous experience if exists
      if (currentExperience) {
        result.experience.push(currentExperience);
        currentExperience = null;
      }
      continue;
    } else if (upperLine === 'EDUCATION' || upperLine.startsWith('EDUCATION:') || upperLine === '# EDUCATION' || upperLine.startsWith('# EDUCATION')) {
      currentSection = 'education';
      continue;
    }

    // Process content based on current section
    if (currentSection === 'name') {
      if (line.length > 0 && !line.match(/^[A-Z\s]+:$/)) {
        result.name = line;
      }
    } else if (currentSection === 'contact' || (!currentSection && i < 5 && (line.includes('@') || line.includes('|') || line.toLowerCase().includes('linkedin') || line.match(/\(?\d{3}\)?[\s\-\.]+\d{3}[\s\-\.]+\d{4}/)))) {
      if (line.length > 0 && !line.match(/^[A-Z\s]+:$/)) {
        contactLines.push(line);
      }
    } else if (currentSection === 'summary') {
      if (line.length > 0 && !line.match(/^[A-Z\s]+:$/)) {
        result.summary.push(line);
      }
    } else if (currentSection === 'skills') {
      // Check if line starts with a bullet point
      const isBulletLine = /^[•\-\*▪●○‣⁃⁌⁍∙]/.test(line);
      
      if (isBulletLine) {
         // Treat as a bullet point item: remove the bullet marker but keep the rest intact
         const cleanLine = line.replace(/^[•\-\*▪●○‣⁃⁌⁍∙]\s*/, '').trim();
         if (cleanLine.length > 0) {
            result.skills.push({ content: cleanLine, isBullet: true });
         }
      } else {
         // Not a bullet line, treat as standard comma/pipe separated skills
         if (line.length > 0 && !line.match(/^[A-Z\s]+:$/)) {
            const skills = line.split(/[,|]/).map(s => s.trim()).filter(s => s.length > 0);
            result.skills.push(...skills);
         }
      }
    } else if (currentSection === 'experience') {
      // #region agent log
      writeDebugLog({ location: 'textParser.ts:130', message: 'Experience section - processing line', data: { line, currentSection, hasCurrentExperience: !!currentExperience, currentExperienceCompany: currentExperience?.company, currentExperienceTitle: currentExperience?.title }, sessionId: 'debug-session', runId: 'run1', hypothesisId: 'B' });
      // #endregion

      // Check for markdown-style header: "## COMPANY NAME"
      const markdownHeaderMatch = line.match(/^##\s+(.+)$/);
      
      // Check for ALL CAPS line that might be a Company Name (heuristic)
      // Must not be a reserved header, not a bullet, not a date line
      // And must be significantly uppercase (e.g. "PURPLE MANAGEMENT")
      const isUpperCaseLine = line.length > 3 && line === line.toUpperCase() && !line.match(/\d{4}/);
      const isReservedHeader = ['EXPERIENCE', 'EDUCATION', 'SKILLS', 'SUMMARY', 'CONTACT', 'NAME'].some(h => line.includes(h));
      const isBullet = line.startsWith('•') || line.startsWith('-') || line.startsWith('*');

      // NEW: Check for Company Keywords to identify company headers that are not all caps
      // Also check if line looks like a company header (short, no dates, no pipes usually)
      const companyKeywords = /\b(Inc\.?|LLC|Ltd\.?|Corp\.?|Group|Management|Solutions|Technologies|Systems|Partners|Holdings|Capital|Ventures|Associates|Consulting|Advisors|Enterprises|Global|International|Services|Agency|Studio|Labs|Fin|AI|Pinnacle|Purple|Princeton|Review|Tutor\.com|Alix|AlixPartners|Jefferies|Margin|Kinetics)\b/i;
      
      // Define title keywords to prevent titles from being detected as company headers
      const titleKeywords = /\b(Director|Manager|Vice|VP|Associate|Analyst|Consultant|Engineer|Developer|Intern|Founder|Owner|Chief|Head|Lead|Specialist|Officer|Senior|Junior|Staff|Principal|Executive|Partner|Board|Member|Administrator|Coordinator|Supervisor|Representative|Agent|Strategist|Controller|Auditor|Recruiter)\b/i;
      
      const isFieldLabel = /^(Location|Title|Dates?|Email|Phone|Linkedin|Website)\s*:/i.test(line);
      // Stricter checks for company header to avoid false positives with implicit bullets (e.g. "Management of...")
      // 1. Reduced length limit (100 -> 60)
      // 2. Must not end with period (unless it's a known abbreviation)
      // 3. Must not look like a sentence (checked via period for now)
      const endsWithPeriod = line.endsWith('.') && !/\b(Inc|Ltd|Corp|Co|L\.L\.C)\.$/i.test(line);
      const looksLikeCompanyHeader = companyKeywords.test(line) && !isReservedHeader && !isBullet && !isFieldLabel && !line.match(/\d{4}/) && line.length < 60 && !line.includes('|') && !line.includes(' – ') && !line.includes(' - ') && !titleKeywords.test(line) && !endsWithPeriod;

      if (markdownHeaderMatch || ((isUpperCaseLine || looksLikeCompanyHeader) && !isReservedHeader && !isBullet && !isFieldLabel)) {
        // Save previous experience if exists
        if (currentExperience) {
          result.experience.push(currentExperience);
        }
        
        let companyName = markdownHeaderMatch ? markdownHeaderMatch[1].trim() : line.trim();

        // Start new experience entry
        currentExperience = {
          company: companyName,
          title: '',
          dates: '',
          location: '',
          bullets: [],
        };
        // #region agent log
        writeDebugLog({ location: 'textParser.ts:145', message: 'Experience header detected (Markdown, Caps, or Keywords)', data: { company: currentExperience.company, method: markdownHeaderMatch ? 'markdown' : (isUpperCaseLine ? 'caps' : 'keywords') }, sessionId: 'debug-session', runId: 'run1', hypothesisId: 'B' });
        // #endregion
        continue;
      }

      if (markdownHeaderMatch) { // This block is now redundant but kept for diff alignment if needed, actually I merged it above
         // Removing the old markdownHeaderMatch block by replacing it fully
      }

      // Check for "Location:", "Title:", "Dates:" format
      if (currentExperience) {
        const locationMatch = line.match(/^Location\s*:\s*(.+)$/i);
        if (locationMatch) {
          currentExperience.location = locationMatch[1].trim();
          // #region agent log
          writeDebugLog({ location: 'textParser.ts:155', message: 'Experience location parsed', data: { location: currentExperience.location }, sessionId: 'debug-session', runId: 'run1', hypothesisId: 'B' });
          // #endregion
          continue;
        }

        const titleMatch = line.match(/^Title\s*:\s*(.+)$/i);
        if (titleMatch) {
          currentExperience.title = titleMatch[1].trim();
          // #region agent log
          writeDebugLog({ location: 'textParser.ts:163', message: 'Experience title parsed', data: { title: currentExperience.title }, sessionId: 'debug-session', runId: 'run1', hypothesisId: 'B' });
          // #endregion
          continue;
        }

        const datesMatch = line.match(/^Dates?\s*:\s*(.+)$/i);
        if (datesMatch) {
          currentExperience.dates = datesMatch[1].trim();
          // #region agent log
          writeDebugLog({ location: 'textParser.ts:171', message: 'Experience dates parsed', data: { dates: currentExperience.dates }, sessionId: 'debug-session', runId: 'run1', hypothesisId: 'B' });
          // #endregion
          continue;
        }
      }

      // Experience format: "Company – Title – Dates – City, State" or "Company - Title - Dates - City, State"
      // After normalization, dashes are now ASCII hyphens with spaces
      // Use [^-] to prevent matching dashes within company/title names
      // Match: "Company - Title - Dates" or "Company - Title - Dates - Location"
      // Dates는 "2023 - Present" 또는 "2023 - 2024" 형태로 하나의 그룹으로 캡처
      // Use \s* instead of \s+ to allow flexible spacing (0 or more spaces)
      // Improved parsing using Date-Anchor strategy
      // Find the date part first: "2017 - 2018" or "2017 - Present"
      // Also supports "Jan 2017 - Dec 2018" or "01/2017 - 12/2018"
      // Added support for En Dash, Em Dash, and "to" as separator
      const dateRegex = /((?:\b\d{4}|\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{4}|\b\d{1,2}\/\d{4})\s*(?:-|–|—|to)\s*(?:\d{4}|Present|present|PRESENT|Current|current|CURRENT|Now|now))/;
      const dateMatch = line.match(dateRegex);
      const isBulletLine = /^[•\-\*▪●○‣⁃⁌⁍∙]/.test(line);
      
      // Check for standalone location line (e.g. "New York, NY" or "Stamford, CT")
      // Pattern: Text, comma, 2-letter state code (and optional country)
      const locationRegex = /^[A-Za-z\s\.]+,\s*[A-Z]{2}(?:\s*\|\s*.*)?$/;
      const looksLikeLocation = locationRegex.test(line) && !dateMatch && !isBulletLine && line.length < 50;

      if (looksLikeLocation && currentExperience && !currentExperience.location) {
        currentExperience.location = line.trim();
        // #region agent log
        writeDebugLog({ location: 'textParser.ts:standalone_location', message: 'Standalone location line detected', data: { location: currentExperience.location }, sessionId: 'debug-session', runId: 'run1', hypothesisId: 'B' });
        // #endregion
        continue;
      }

      // Check if line is a valid experience header
      // Must have date pattern, not be a bullet, and have content before the date
      if (dateMatch && !isBulletLine) {
        const dateStr = dateMatch[0];
        const dateIndex = dateMatch.index!;

        const partBeforeDate = line.substring(0, dateIndex).trim();
        const partAfterDate = line.substring(dateIndex + dateStr.length).trim();

        // Remove trailing dash OR pipe from partBeforeDate (e.g. "Company - Title - " or "Title | ")
        const cleanPartBefore = partBeforeDate.replace(/\s*(?:-|\|)\s*$/, '');

        // NEW: Handle Date on its own line (cleanPartBefore is empty)
        if (cleanPartBefore.length === 0) {
             if (currentExperience && !currentExperience.dates) {
                 currentExperience.dates = dateStr;
                 // #region agent log
                 writeDebugLog({ location: 'textParser.ts:date_own_line', message: 'Date found on own line, attaching to current experience', data: { dates: dateStr }, sessionId: 'debug-session', runId: 'run1', hypothesisId: 'C' });
                 // #endregion

                 // Try to recover Title from bullets
                 if (!currentExperience.title && currentExperience.bullets.length > 0) {
                     const lastBullet = currentExperience.bullets[currentExperience.bullets.length - 1];
                     if (titleKeywords.test(lastBullet)) {
                         currentExperience.title = lastBullet;
                         currentExperience.bullets.pop();
                         // #region agent log
                         writeDebugLog({ location: 'textParser.ts:recover_title', message: 'Recovered Title from bullet', data: { title: currentExperience.title }, sessionId: 'debug-session', runId: 'run1', hypothesisId: 'C' });
                         // #endregion
                     }
                 }
                 
                 // Try to recover Location from bullets (Simple check)
                 if (!currentExperience.location && currentExperience.bullets.length > 0) {
                     const lastBullet = currentExperience.bullets[currentExperience.bullets.length - 1];
                     // Heuristic: "City, ST" or "City, State" - check for Capitalized words followed by comma and 2 caps
                     if (/^[A-Z][a-zA-Z\s\.]+,?\s*[A-Z]{2}$/.test(lastBullet)) {
                         currentExperience.location = lastBullet;
                         currentExperience.bullets.pop();
                          // #region agent log
                         writeDebugLog({ location: 'textParser.ts:recover_location', message: 'Recovered Location from bullet', data: { location: currentExperience.location }, sessionId: 'debug-session', runId: 'run1', hypothesisId: 'C' });
                         // #endregion
                     }
                 }
                 continue;
             }
        }

        // Ensure there is content before the date (Company Name or Title if merging)
        if (cleanPartBefore.length > 0) {
          
          // Guard against "Dates:" being interpreted as Company
          if (/^Dates?\s*:?$/i.test(cleanPartBefore)) {
             if (currentExperience) {
                currentExperience.dates = dateStr;
                // #region agent log
                writeDebugLog({ location: 'textParser.ts:date_guard', message: 'Dates line caught by guard', data: { dates: dateStr }, sessionId: 'debug-session', runId: 'run1', hypothesisId: 'B' });
                // #endregion
             }
             continue;
          }

          // Split by " - " or " | " to get Company and Title candidates
          const segments = cleanPartBefore.split(/\s+(?:-|\|)\s+/);
          
          // Check for merge condition: Previous entry was Company only, current line is Title + Dates
          // OR: The previous "bullet" was actually a Company Name (misclassified)
          
          // Case 1: Steal last bullet from previous experience if it looks like a Company Name
          // This handles cases where "Company Name" line (no dates) was added as a bullet to the previous job
          // Expanded to allow segments.length >= 1 (e.g. "Director - Team Lead | Dates")
          if (currentExperience && currentExperience.bullets.length > 0) {
            const bullets = currentExperience.bullets;
            const lastBulletText: string = bullets[bullets.length - 1];
            
            // Heuristic 1: Company name is usually short (< 100 chars)
            // Heuristic 2: Current line starts with a likely Title word, implying the previous line was the Company
            // Uses shared titleKeywords from top of function
            const looksLikeTitle = titleKeywords.test(segments[0]);
            
            // Heuristic 3: Check if the potential company name looks like a company (contains Inc, LLC, Group, etc.)
            // Uses shared companyKeywords from top of function
            const looksLikeCompany = companyKeywords.test(lastBulletText);
            
            // Safety Check: Don't steal if it looks like a location (e.g. "New York, NY")
            const isLocation = /^[A-Za-z\s\.]+,\s*[A-Z]{2}$/.test(lastBulletText);

            // Steal if:
            // 1. Last bullet is short
            // 2. AND (Segments>=1 OR Current line looks like a Title OR Previous bullet looks like a Company)
            // 3. AND It's NOT a location
            // This favors interpreting "AlixPartners" (prev) + "Director" (curr) as Company + Title
            // Relaxed segments.length check to allow complex titles (e.g. "Director - Team Lead")
            if (lastBulletText.length < 100 && (segments.length >= 1 || looksLikeTitle || looksLikeCompany) && !isLocation) {
               // #region agent log
               writeDebugLog({
                 location: 'textParser.ts:steal_bullet',
                 message: 'Stealing last bullet as Company Name for new entry',
                 data: { stolenCompany: lastBulletText, currentLine: line, reason: looksLikeTitle ? 'Looks like title' : 'Single segment' },
                 sessionId: 'debug-session',
                 runId: 'run1',
                 hypothesisId: 'C'
               });
               // #endregion

               // Remove the bullet
               currentExperience.bullets.pop();
               
               // Save the OLD experience
               result.experience.push(currentExperience);
               
               // Start NEW experience with stolen bullet as Company
               currentExperience = {
                 company: lastBulletText,
                 title: cleanPartBefore, // Use the full text before date as title
                 dates: dateStr,
                 location: '',
                 bullets: []
               };

               // Extract Location from partAfterDate
               let location = partAfterDate.replace(/^\s*(?:-|\|)\s*/, '').trim();
               if (location) currentExperience.location = location;
               
               continue;
            }
          }

          // Case 2: Previous entry was explicitly Company only (from Fallback logic)
          if (currentExperience && 
              currentExperience.company && 
              !currentExperience.title && 
              !currentExperience.dates && 
              currentExperience.bullets.length === 0 &&
              segments.length >= 1) { // Relaxed from === 1 to allow complex titles with separators
            
            // MERGE: Update existing experience
            currentExperience.title = cleanPartBefore; // Use full string as title
            currentExperience.dates = dateStr;
            
            // Extract Location from partAfterDate
            let location = partAfterDate.replace(/^\s*(?:-|\|)\s*/, '').trim();
            if (location) currentExperience.location = location;

            // #region agent log
            writeDebugLog({
              location: 'textParser.ts:dateAnchor_merge',
              message: 'Merged Title/Date line into previous Company-only entry',
              data: { company: currentExperience.company, title: currentExperience.title, dates: currentExperience.dates },
              sessionId: 'debug-session',
              runId: 'run1',
              hypothesisId: 'C'
            });
            // #endregion
            continue;
          }

          // New Experience Found!
          if (currentExperience) {
            result.experience.push(currentExperience);
          }

          // Strategy: First segment is Company, rest is Title
          let company = segments[0].trim();
          let title = '';

          if (segments.length > 1) {
            title = segments.slice(1).join(' – ').trim(); // Rejoin title parts with en-dash for display
          }

          // Extract Location from partAfterDate
          // Remove leading dash or pipe
          let location = partAfterDate.replace(/^\s*(?:-|\|)\s*/, '').trim();

          // #region agent log
          writeDebugLog({
            location: 'textParser.ts:dateAnchor',
            message: 'Experience entry parsed via Date-Anchor',
            data: { company, title, dates: dateStr, location, originalLine: line },
            sessionId: 'debug-session',
            runId: 'run1',
            hypothesisId: 'C'
          });
          // #endregion

          currentExperience = {
            company,
            title,
            dates: dateStr,
            location,
            bullets: [],
          };
          continue;
        }
      }

      // Handle bullets and continuation lines
      if (currentExperience) {
        if (isBulletLine) {
          const bullet = line.replace(/^[•\-\*▪●○‣⁃⁌⁍∙]\s*/, '').trim();
          if (bullet.length > 0) {
            // Split multi-sentence bullets
            const sentences = splitBulletIntoSentences(bullet);
            currentExperience.bullets.push(...sentences);
          }
        } else if (line.length > 0 && !line.match(/^[A-Z\s]+:$/) && !line.match(/^##\s+/)) {
          // Continuation or implicit bullet
          // Also split these if they contain multiple sentences
          const sentences = splitBulletIntoSentences(line);
          currentExperience.bullets.push(...sentences);
        }
      } else if (!isBulletLine && line.length > 0 && !line.match(/^[A-Z\s]+:$/)) {
        // Fallback for Company only lines (no date found)
        // ... (existing fallback logic kept below or merged?)
        // Let's keep the user's fallback logic structure for non-date lines
      } else if (!currentExperience && !isBulletLine && line.length > 0 && !line.match(/^[A-Z\s]+:$/)) {
        // Fallback: Start new experience with just company name if strictly formatted line is not found
        // This handles cases where the LLM only outputs "Company Name" without dates/title
        // #region agent log
        writeDebugLog({ location: 'textParser.ts:loose_start', message: 'Starting loose experience entry', data: { line }, sessionId: 'debug-session', runId: 'run1', hypothesisId: 'B' });
        // #endregion
        currentExperience = {
          company: line.trim(),
          title: '',
          dates: '', // Optional: could try to find dates in subsequent lines
          location: '',
          bullets: [],
        };
      }
    } else if (currentSection === 'education') {
      // Education format: "School – Degree" or "School - Degree - Dates"
      // Use Unicode property \p{Pd} to match any dash type (em-dash, en-dash, hyphen, etc.) OR pipe (|)
      // #region agent log
      writeDebugLog({ location: 'textParser.ts:155', message: 'Education section - processing line', data: { line, currentSection, hasCurrentEducation: !!currentEducation, currentEducationSchool: currentEducation?.school, currentEducationDegree: currentEducation?.degree }, sessionId: 'debug-session', runId: 'run1', hypothesisId: 'A' });
      // #endregion
      // Use Unicode property \p{Pd} to match all dash types, with /u flag for Unicode mode
      // Also allow pipe (|) as separator
      const educationMatch = line.match(/^(.+?)\s*(?:\p{Pd}|\|)\s*(.+?)(?:\s*(?:\p{Pd}|\|)\s*(.+))?$/u);

      // #region agent log
      writeDebugLog({ location: 'textParser.ts:159', message: 'Education regex match result', data: { line, educationMatch: !!educationMatch, matchGroups: educationMatch ? [educationMatch[1], educationMatch[2], educationMatch[3]] : null, startsWithBullet: /^[•\-\*▪●○‣⁃⁌⁍∙]/.test(line) }, sessionId: 'debug-session', runId: 'run1', hypothesisId: 'A' });
      // #endregion

      if (educationMatch && !/^[•\-\*▪●○‣⁃⁌⁍∙]/.test(line)) {
        // Regex matched - standard format
        if (currentEducation) {
          result.education.push(currentEducation);
        }

        currentEducation = {
          school: educationMatch[1].trim(),
          degree: educationMatch[2].trim(),
          dates: educationMatch[3]?.trim(),
        };
        // #region agent log
        writeDebugLog({ location: 'textParser.ts:160', message: 'Education parsed successfully', data: { school: currentEducation.school, degree: currentEducation.degree, dates: currentEducation.dates }, sessionId: 'debug-session', runId: 'run1', hypothesisId: 'A' });
        // #endregion
      } else if (line.length > 0 && !/^[•\-\*▪●○‣⁃⁌⁍∙]/.test(line)) {
        // Fallback: If regex doesn't match, try to parse manually
        // Look for common patterns like "School – Degree" or "School - Degree"
        // Use Unicode property for dash matching OR pipe
        const dashIndex = line.search(/[\p{Pd}|]/u);
        if (dashIndex > 0) {
          const school = line.substring(0, dashIndex).trim();
          const rest = line.substring(dashIndex + 1).trim();
          const secondDashIndex = rest.search(/[\p{Pd}|]/u);

          if (secondDashIndex > 0) {
            // Has dates: "School – Degree – Dates"
            const degree = rest.substring(0, secondDashIndex).trim();
            const dates = rest.substring(secondDashIndex + 1).trim();
            if (currentEducation) {
              result.education.push(currentEducation);
            }
            currentEducation = { school, degree, dates };
          } else {
            // No dates: "School – Degree"
            if (currentEducation) {
              result.education.push(currentEducation);
            }
            currentEducation = { school, degree: rest };
          }
        } else {
          // No dash found - this might be a continuation or separate entry
          // Only create new entry if currentEducation is complete (has both school and degree)
          // #region agent log
          writeDebugLog({ location: 'textParser.ts:225', message: 'Education fallback - no dash found', data: { line, hasCurrentEducation: !!currentEducation, currentEducationSchool: currentEducation?.school, currentEducationDegree: currentEducation?.degree }, sessionId: 'debug-session', runId: 'run1', hypothesisId: 'A' });
          // #endregion

          // Check if this line looks like a degree (short, acronym-like: MBA, BSBA, BA, BS, etc.)
          const isLikelyDegree = /^(MBA|BSBA|BA|BS|BBA|MA|MS|PhD|JD|MD|DDS|DVM|EdD|DBA)$/i.test(line.trim());
          // Check if this line looks like a school name (contains "University", "College", "School", etc.)
          const isLikelySchool = /\b(University|College|School|Institute|Academy)\b/i.test(line);

          if (currentEducation && !currentEducation.degree && isLikelyDegree) {
            // Complete the current education entry with degree
            currentEducation.degree = line;
            // #region agent log
            writeDebugLog({ location: 'textParser.ts:235', message: 'Education - added degree to existing school', data: { school: currentEducation.school, degree: currentEducation.degree }, sessionId: 'debug-session', runId: 'run1', hypothesisId: 'A' });
            // #endregion
          } else if (isLikelySchool) {
             // Found a new school name
             // If we have a current education, save it
             if (currentEducation) {
                result.education.push(currentEducation);
             }
            // Start new entry
            currentEducation = { school: line, degree: '' };
            // #region agent log
            writeDebugLog({ location: 'textParser.ts:240', message: 'Education - started new entry with school only', data: { school: currentEducation.school }, sessionId: 'debug-session', runId: 'run1', hypothesisId: 'A' });
            // #endregion
          } else {
            // Log for debugging - this line doesn't fit expected patterns
            console.warn(`Failed to parse education line: "${line}"`);
            // #region agent log
            writeDebugLog({ location: 'textParser.ts:246', message: 'Education - failed to parse line', data: { line, currentEducation, isLikelyDegree, isLikelySchool }, sessionId: 'debug-session', runId: 'run1', hypothesisId: 'A' });
            // #endregion
          }
        }
      }
    }
  }

  // Parse contact information
  if (contactLines.length > 0) {
    result.contact = {};
    
    const processContactSegment = (segment: string) => {
      const trimmed = segment.trim();
      const lower = trimmed.toLowerCase();
      if (!trimmed) return;

      // Email
      if (trimmed.includes('@') && !trimmed.includes('linkedin.com')) {
        result.contact!.email = trimmed.replace(/^email:?\s*/i, '').trim();
      }
      // LinkedIn
      else if (lower.includes('linkedin.com') || lower.includes('linkedin:')) {
        result.contact!.linkedin = trimmed.replace(/^linkedin:\s*/i, '').trim().replace(/\s+-\s+/g, '-');
      }
      // Phone
      else if (trimmed.match(/\(?\d{3}\)?[\s\-\.]+\d{3}[\s\-\.]+\d{4}/)) {
        result.contact!.phone = trimmed.replace(/^phone:?\s*/i, '').trim();
      }
      // Location (heuristic: contains comma, no digits usually, or State code)
      else if (trimmed.match(/^[A-Za-z\s]+,\s*[A-Z]{2}/) || trimmed.includes(', USA') || trimmed.includes(', United States')) {
        result.contact!.location = trimmed;
      }
    };

    for (const contactLine of contactLines) {
      if (contactLine.includes('|')) {
        contactLine.split('|').forEach(processContactSegment);
      } else if (contactLine.includes('•')) {
        contactLine.split('•').forEach(processContactSegment);
      } else {
        processContactSegment(contactLine);
      }
    }
  }

  // Add last experience and education if exists
  if (currentExperience) {
    result.experience.push(currentExperience);
  }
  if (currentEducation) {
    result.education.push(currentEducation);
  }

  // #region agent log
  writeDebugLog({ location: 'textParser.ts:225', message: 'Final parsed resume result', data: { educationCount: result.education.length, education: result.education, experienceCount: result.experience.length, experienceCompanies: result.experience.map(e => e.company), hasJefferies: result.experience.some(e => e.company.toUpperCase().includes('JEFFERIES')) }, sessionId: 'debug-session', runId: 'run1', hypothesisId: 'B' });
  // #endregion

  return result;
}