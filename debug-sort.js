const { parseResumeText } = require("./dist/utils/textParser.js");

const text = `Juwon Lee
Vice President of Finance
Stamford, CT | (224) 500-9863 | ljw0716@gmail.com

EXPERIENCE
MARGIN KINETICS
Founder, Principal Consultant
2023 - Present
- Provided CFO services

THE PRINCETON REVIEW & TUTOR.COM
Chief Financial Officer
2019 - 2023
- Led financial turnaround

ALIXPARTNERS (Zolfo Cooper)
Vice President
2017 - 2018
- Provided restructuring services

JEFFERIES
Vice President
2014 - 2017
- Led M&A transactions

EDUCATION
KELLLOGG SCHOOL OF MANAGEMENT
MBA

SKILLS
Finance, Accounting`;

const parsed = parseResumeText(text);

const COMPANY_PRIORITY = [
  { keyword: "MARGIN KINETICS", priority: 1 },
  { keyword: "PRINCETON REVIEW", priority: 2 },
  { keyword: "TUTOR.COM", priority: 2 },
  { keyword: "ALIXPARTNERS", priority: 3 },
  { keyword: "ALIX", priority: 3 },
  { keyword: "JEFFERIES", priority: 4 },
  { keyword: "HANWHA AEROSPACE", priority: 5 }
];

const MAX_ROLES = 4;

const experiencesWithPriority = parsed.experience.map((exp, index) => {
  const companyUpper = exp.company.toUpperCase();
  let foundPriority = 999;

  for (const cp of COMPANY_PRIORITY) {
    if (companyUpper === cp.keyword ||
        companyUpper.includes(cp.keyword + " ") ||
        companyUpper.includes(" " + cp.keyword) ||
        companyUpper.includes(" " + cp.keyword + " ") ||
        companyUpper.startsWith(cp.keyword) ||
        companyUpper.endsWith(cp.keyword)) {
      foundPriority = cp.priority;
      break;
    }
  }

  return {
    exp,
    priorityIndex: foundPriority,
    originalIndex: index
  };
});

console.log("=== Before Sort ===");
experiencesWithPriority.forEach(e => console.log(e.exp.company, "-> priority:", e.priorityIndex));

const not999 = 999;
experiencesWithPriority.sort((a, b) => {
  const pa = a.priorityIndex;
  const pb = b.priorityIndex;
  if (pa !== not999 && pb !== not999) {
    return pa - pb;
  }
  if (pa !== not999) return -1;
  if (pb !== not999) return 1;
  return a.originalIndex - b.originalIndex;
});

console.log("\n=== After Sort ===");
const sorted = experiencesWithPriority.slice(0, MAX_ROLES).map(item => item.exp);
sorted.forEach(e => console.log(e.company));
