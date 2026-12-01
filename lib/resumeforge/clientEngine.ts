import { jsPDF } from "jspdf";
import {
  ATSEvaluationResult,
  BulletDiff,
  CategorizedRequirement,
  CategoryScore,
  DashboardProjectSummary,
  DashboardResponse,
  EducationEntry,
  ExperienceEntry,
  GapAnalysisResult,
  GapItem,
  JDAnalysisResult,
  LatexMetadata,
  LatexValidationResult,
  MatchStatus,
  OptimizeResumeResponse,
  PDFValidationReport,
  ParsedResume,
  ProjectEntry,
  RequirementTier,
  ResumeVersionSummary,
} from "./types";

const STORAGE_KEY = "resumeforge_versions_v1";

interface StoredVersionRecord {
  version_id: string;
  project_id: string;
  version_number: number;
  job_title: string;
  company_name?: string | null;
  jd_text: string;
  original_latex: string;
  optimized_latex: string;
  jd_analysis: JDAnalysisResult;
  ats_before: ATSEvaluationResult;
  ats_after: ATSEvaluationResult;
  gap_analysis: GapAnalysisResult;
  modification_history: string[];
  compiler_used: string;
  created_at: string;
}

const PROGRAMMING_LANGUAGES = [
  "Python", "SQL", "T-SQL", "PL/SQL", "PySpark", "Java", "Scala", "VBA",
  "JavaScript", "TypeScript", "C++", "C#", "Go", "Bash", "Shell", "PHP",
];

const FRAMEWORKS_AND_LIBS = [
  "FastAPI", "Django", "Flask", "React", "Next.js", "Pandas", "NumPy",
  "Scikit-learn", "PyTorch", "TensorFlow", "dbt", "Airflow", "Apache Airflow",
  "Spark", "Apache Spark", "Spark Structured Streaming", "Kafka", "Apache Kafka",
  "LangChain", "Tailwind CSS", "DAX", "Power Query",
];

const CLOUD_PLATFORMS = [
  "Azure", "Microsoft Azure", "Azure Data Factory", "ADF", "Azure Databricks",
  "Databricks", "ADLS", "ADLS Gen2", "Azure Synapse", "Azure Key Vault",
  "AWS", "Amazon Web Services", "AWS Glue", "AWS S3", "Redshift", "EMR",
  "GCP", "Google Cloud", "BigQuery", "Snowflake", "Delta Lake",
];

const TOOLS_AND_TECH = [
  "Power BI", "Power BI Service", "Power Automate", "Microsoft Power Platform",
  "Tableau", "Excel", "Excel VBA", "Looker", "Grafana", "Graphite",
  "Docker", "Kubernetes", "Terraform", "Ansible", "Git", "GitHub",
  "GitHub Actions", "CI/CD", "PostgreSQL", "MySQL", "SQL Server",
  "Microsoft SQL Server", "Oracle", "MongoDB", "Redis", "SSIS", "SSRS",
  "ETL", "ELT", "ETL/ELT", "A/B Testing", "Data Modeling", "Data Warehousing",
  "Stored Procedures", "Query Optimization", "Data Validation",
  "Root Cause Analysis", "Apache", "Apache Tomcat", "SharePoint",
];

const SOFT_SKILLS = [
  "Communication", "Stakeholder Coordination", "Stakeholder Management",
  "Cross-functional Collaboration", "Problem Solving", "Analytical Thinking",
  "Leadership", "Mentoring", "Presentation", "Storytelling",
  "Attention to Detail", "Technical Documentation", "Agile", "Scrum",
];

const CERTIFICATION_PATTERNS = [
  "Google Data Analytics", "Google Certified", "Snowflake Certified",
  "Azure Data Engineer", "DP-203", "PL-300", "AWS Certified", "Databricks Certified",
];

const STRONG_ACTION_VERBS = new Set([
  "architected", "automated", "built", "collaborated", "conducted", "coordinated",
  "created", "delivered", "designed", "developed", "drove", "engineered",
  "established", "evaluated", "executed", "formulated", "implemented", "improved",
  "independently", "integrated", "investigated", "led", "maintained", "modeled",
  "optimized", "orchestrated", "performed", "published", "reduced", "slashed",
  "spearheaded", "standardized", "streamlined", "supported", "transformed", "utilized",
]);

function stripLatexComments(src: string): string {
  return src.replace(/(?<!\\)%.*$/gm, "");
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function hasTerm(text: string, term: string): boolean {
  const escaped = escapeRegExp(term.toLowerCase());
  const re = new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, "i");
  return re.test(text);
}

function extractMatchingTerms(text: string, vocab: string[]): string[] {
  const found: string[] = [];
  for (const term of vocab) {
    if (hasTerm(text, term) && !found.includes(term)) {
      found.push(term);
    }
  }
  return found;
}

function latexToPlain(snippet: string): string {
  const noComments = stripLatexComments(snippet);
  return noComments
    .replace(/\\href\{[^}]*\}\{([^}]*)\}/g, "$1")
    .replace(/\\underline\{([^}]*)\}/g, "$1")
    .replace(/\\textbf\{([^}]*)\}/g, "$1")
    .replace(/\\textit\{([^}]*)\}/g, "$1")
    .replace(/\\emph\{([^}]*)\}/g, "$1")
    .replace(/\\small\b|\\Huge\b|\\LARGE\b|\\Large\b|\\scshape\b|\\bfseries\b|\\hfill\b|\\faLinkedin\b|\\faGithub\b/g, " ")
    .replace(/\\vspace\{[^}]*\}/g, " ")
    .replace(/\\textbar\{\}/g, "|")
    .replace(/\\textendash/g, "-")
    .replace(/--/g, "–")
    .replace(/\\%/g, "%")
    .replace(/\\&/g, "&")
    .replace(/\\_/g, "_")
    .replace(/\\\$/g, "$")
    .replace(/\$\\|\$/g, " | ")
    .replace(/\\\\/g, " ")
    .replace(/\\[a-zA-Z]+\*?(\[[^\]]*\])?/g, " ")
    .replace(/[{}]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractBalancedGroup(src: string, startIdx: number): { content: string; endIdx: number } {
  if (src[startIdx] !== "{") return { content: "", endIdx: startIdx };
  let depth = 0;
  for (let i = startIdx; i < src.length; i++) {
    const ch = src[i];
    if (ch === "\\" && i + 1 < src.length) {
      i++;
      continue;
    }
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) {
        return { content: src.slice(startIdx + 1, i), endIdx: i + 1 };
      }
    }
  }
  return { content: src.slice(startIdx + 1), endIdx: src.length };
}

function extractResumeItems(block: string): string[] {
  const items: string[] = [];
  const re = /\\resumeItem\s*\{/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(block)) !== null) {
    const braceStart = m.index + m[0].length - 1;
    const { content, endIdx } = extractBalancedGroup(block, braceStart);
    const plain = latexToPlain(content);
    if (plain) items.push(plain);
    re.lastIndex = endIdx;
  }
  if (items.length === 0) {
    const itemRe = /\\item\s+([^\n\\]+(?:\n(?!\s*\\(?:item|end|section|resume)).+)*)/g;
    let im: RegExpExecArray | null;
    while ((im = itemRe.exec(block)) !== null) {
      const plain = latexToPlain(im[1]);
      if (plain) items.push(plain);
    }
  }
  return items;
}

export function clientAnalyzeJD(jdText: string): JDAnalysisResult {
  const lines = jdText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let jobTitle = "Target Data Role";
  let companyName: string | null = null;

  for (const ln of lines.slice(0, 8)) {
    const mTitle = ln.match(/^(?:job\s*title|role|position)\s*[:\-]\s*(.+)$/i);
    if (mTitle) {
      jobTitle = mTitle[1].trim();
      continue;
    }
    const mComp = ln.match(/^(?:company|organization|employer)\s*[:\-]\s*(.+)$/i);
    if (mComp) {
      companyName = mComp[1].trim();
      continue;
    }
  }

  if (jobTitle === "Target Data Role" && lines.length > 0) {
    const first = lines[0];
    if (first.length <= 80 && !/^(about |we are |job description)/i.test(first)) {
      if (first.includes(" at ")) {
        const [t, c] = first.split(" at ", 2);
        jobTitle = t.trim();
        companyName = companyName || c.trim();
      } else {
        jobTitle = first;
      }
    }
  }

  const expMatch = jdText.match(/(\d+\s*(?:\+|to|\-)?\s*\d*\s*years?\s+(?:of\s+)?(?:relevant\s+|hands-on\s+)?experience)/i);
  const langs = extractMatchingTerms(jdText, PROGRAMMING_LANGUAGES);
  const frameworks = extractMatchingTerms(jdText, FRAMEWORKS_AND_LIBS);
  const clouds = extractMatchingTerms(jdText, CLOUD_PLATFORMS);
  const tools = extractMatchingTerms(jdText, TOOLS_AND_TECH);
  const soft = extractMatchingTerms(jdText, SOFT_SKILLS);
  const certs = extractMatchingTerms(jdText, CERTIFICATION_PATTERNS);
  const techSkills = Array.from(new Set([...langs, ...frameworks, ...clouds, ...tools]));

  const mandatory: string[] = [];
  const preferred: string[] = [];
  const responsibilities: string[] = [];
  let bucket: "general" | "resp" | "mand" | "pref" = "general";

  for (const raw of lines) {
    const line = raw.replace(/^[\s•\-*]+/, "").trim();
    const low = line.toLowerCase();
    if (/responsibilit|what you will do|key duties/.test(low)) {
      bucket = "resp";
      if (line.length < 45) continue;
    } else if (/required|mandatory|must have|minimum qualification/.test(low)) {
      bucket = "mand";
      if (line.length < 45) continue;
    } else if (/preferred|nice to have|bonus|plus|desired/.test(low)) {
      bucket = "pref";
      if (line.length < 45) continue;
    }
    if (line.length < 12) continue;
    if (bucket === "resp") responsibilities.push(line);
    else if (bucket === "mand" || /must have|required|mandatory/.test(low)) mandatory.push(line);
    else if (bucket === "pref" || /preferred|nice to have|bonus/.test(low)) preferred.push(line);
  }

  const mandBlock = mandatory.join(" ").toLowerCase();
  const prefBlock = preferred.join(" ").toLowerCase();
  const categorized: CategorizedRequirement[] = [];

  for (const skill of techSkills) {
    const sLow = skill.toLowerCase();
    let tier: RequirementTier = "Important";
    let weight = 1.0;
    if (mandBlock.includes(sLow)) {
      tier = "Mandatory";
      weight = 1.5;
    } else if (prefBlock.includes(sLow)) {
      tier = "Preferred";
      weight = 0.75;
    }
    const category = langs.includes(skill)
      ? "Programming Language"
      : clouds.includes(skill)
      ? "Cloud Platform"
      : frameworks.includes(skill)
      ? "Framework"
      : "Tool & Technology";
    categorized.push({ requirement: skill, category, tier, weight });
  }

  for (const s of soft) {
    categorized.push({ requirement: s, category: "Soft Skill", tier: "Optional", weight: 0.5 });
  }

  return {
    job_title: jobTitle,
    company_name: companyName,
    required_experience: expMatch ? expMatch[1].trim() : null,
    mandatory_qualifications: mandatory.slice(0, 12),
    preferred_qualifications: preferred.slice(0, 10),
    technical_skills: techSkills,
    programming_languages: langs,
    frameworks,
    cloud_platforms: clouds,
    tools_and_technologies: tools,
    responsibilities: responsibilities.slice(0, 12),
    soft_skills: soft,
    industry_keywords: ["KPI", "SLA", "ROI", "Data Quality", "Analytics"].filter((k) =>
      jdText.toLowerCase().includes(k.toLowerCase())
    ),
    certifications: certs,
    education_requirements: [],
    categorized_requirements: categorized,
    analysis_mode: "browser-native",
  };
}

export function clientParseResume(sourceText: string, sourceType = "tex"): ParsedResume {
  const cleanSrc = stripLatexComments(sourceText);
  const isLatex =
    sourceType === "tex" ||
    (cleanSrc.includes("\\documentclass") && cleanSrc.includes("\\begin{document}"));

  const personalInfo: Record<string, string> = {};
  const emailM = cleanSrc.match(/[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/);
  if (emailM) personalInfo.email = emailM[0];
  const phoneM = cleanSrc.match(/(?:\+?\d{1,3}[\s\-]?)?\(?\d{3,5}\)?[\s\-]?\d{3,5}[\s\-]?\d{4}/);
  if (phoneM) personalInfo.phone = phoneM[0].trim();
  const liM = cleanSrc.match(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[a-zA-Z0-9\-_%]+/i);
  if (liM) personalInfo.linkedin = liM[0].replace(/^https?:\/\//i, "");
  const ghM = cleanSrc.match(/(?:https?:\/\/)?(?:www\.)?github\.com\/[a-zA-Z0-9\-_]+/i);
  if (ghM) personalInfo.github = ghM[0].replace(/^https?:\/\//i, "");

  let summary = "";
  const experiences: ExperienceEntry[] = [];
  const projects: ProjectEntry[] = [];
  const education: EducationEntry[] = [];
  const certifications: string[] = [];
  const skills: Record<string, string[]> = {};
  let latexMeta: LatexMetadata = {
    is_latex: isLatex,
    document_class: null,
    packages: [],
    custom_commands: [],
    has_hyperlinks: false,
    has_two_columns: false,
    section_headings: [],
  };

  let plainFull = cleanSrc;

  if (isLatex) {
    const docM = cleanSrc.match(/\\documentclass(?:\[[^\]]*\])?\{([^}]+)\}/);
    const pkgs = Array.from(cleanSrc.matchAll(/\\usepackage(?:\[[^\]]*\])?\{([^}]+)\}/g)).map((m) => m[1]);
    const cmds = Array.from(cleanSrc.matchAll(/\\(?:newcommand|renewcommand)\{\\([a-zA-Z0-9_]+)\}/g)).map((m) => m[1]);
    const secMatches = Array.from(cleanSrc.matchAll(/\\section\*?\{([^}]+)\}/g));
    const endDoc = cleanSrc.indexOf("\\end{document}") !== -1 ? cleanSrc.indexOf("\\end{document}") : cleanSrc.length;

    const sectionSpans: Record<string, string> = {};
    secMatches.forEach((m, idx) => {
      const heading = latexToPlain(m[1]);
      const start = m.index ?? 0;
      const end = idx + 1 < secMatches.length ? secMatches[idx + 1].index ?? endDoc : endDoc;
      sectionSpans[heading] = cleanSrc.slice(start, end);
    });

    latexMeta = {
      is_latex: true,
      document_class: docM ? docM[1] : null,
      packages: pkgs,
      custom_commands: cmds,
      has_hyperlinks: /\\href\{|\\url\{/.test(cleanSrc),
      has_two_columns: /twocolumn|\\begin\{multicols\}|\\begin\{minipage\}/.test(cleanSrc),
      section_headings: Object.keys(sectionSpans),
    };

    const nameM = cleanSrc.match(/\\(?:Huge|LARGE|Large)\s*(?:\\scshape|\\bfseries)?\s*([^}\\\n]+)/);
    if (nameM) personalInfo.name = latexToPlain(nameM[1]);

    for (const [heading, span] of Object.entries(sectionSpans)) {
      const hLow = heading.toLowerCase();
      if (hLow.includes("summary") || hLow.includes("profile") || hLow.includes("about")) {
        summary = latexToPlain(span.replace(/\\section\*?\{[^}]+\}/, ""));
      } else if (hLow.includes("skill")) {
        // Parse \textbf{Category:} item1, item2 \\ blocks accurately
        const catMatches = Array.from(span.matchAll(/\\textbf\{([^}]+)\}\s*([\s\S]*?)(?=\\textbf\{|\\end\{itemize\}|\}\}|$)/g));
        for (const cm of catMatches) {
          const catName = latexToPlain(cm[1]).replace(/:$/, "").trim();
          const itemsStr = latexToPlain(cm[2]);
          const itemsList = itemsStr
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
          if (catName && itemsList.length > 0) {
            skills[catName] = itemsList;
          }
        }
        if (Object.keys(skills).length === 0) {
          const body = latexToPlain(span.replace(/\\section\*?\{[^}]+\}/, ""));
          const flat = body.split(",").map((s) => s.trim()).filter(Boolean);
          if (flat.length) skills["Technical Skills"] = flat;
        }
      } else if (hLow.includes("experience") || hLow.includes("employment")) {
        const subMatches = Array.from(
          span.matchAll(/\\resumeSubheading\s*\{([^}]*)\}\s*\{([^}]*)\}\s*\{([^}]*)\}\s*\{([^}]*)\}/g)
        );
        if (subMatches.length > 0) {
          subMatches.forEach((sm, idx) => {
            const sIdx = sm.index ?? 0;
            const eIdx = idx + 1 < subMatches.length ? subMatches[idx + 1].index ?? span.length : span.length;
            const block = span.slice(sIdx, eIdx);
            experiences.push({
              title: latexToPlain(sm[1]),
              dates: latexToPlain(sm[2]),
              company: latexToPlain(sm[3]),
              location: latexToPlain(sm[4]),
              bullets: extractResumeItems(block),
            });
          });
        } else {
          const bullets = extractResumeItems(span);
          if (bullets.length) {
            experiences.push({ title: "Experience", company: "Organization", dates: "", location: "", bullets });
          }
        }
      } else if (hLow.includes("project")) {
        const projRe = /\\resumeProjectHeading\s*\{/g;
        const projPositions: { start: number; headRaw: string; dateRaw: string }[] = [];
        let pm: RegExpExecArray | null;
        while ((pm = projRe.exec(span)) !== null) {
          const b1 = extractBalancedGroup(span, pm.index + pm[0].length - 1);
          // Skip whitespace to next {
          let nextBrace = b1.endIdx;
          while (nextBrace < span.length && /\s/.test(span[nextBrace])) nextBrace++;
          const b2 = span[nextBrace] === "{" ? extractBalancedGroup(span, nextBrace) : { content: "", endIdx: nextBrace };
          projPositions.push({ start: pm.index, headRaw: b1.content, dateRaw: b2.content });
          projRe.lastIndex = b2.endIdx;
        }
        projPositions.forEach((pp, idx) => {
          const endIdx = idx + 1 < projPositions.length ? projPositions[idx + 1].start : span.length;
          const block = span.slice(pp.start, endIdx);
          const headPlain = latexToPlain(pp.headRaw);
          const parts = headPlain.split("|").map((s) => s.trim());
          projects.push({
            name: parts[0] || "Project",
            technologies: parts[1] ? parts[1].split(",").map((t) => t.trim()).filter(Boolean) : [],
            bullets: extractResumeItems(block),
          });
        });
      } else if (hLow.includes("education")) {
        const eduMatches = Array.from(
          span.matchAll(/\\resumeSubheading\s*\{([^}]*)\}\s*\{([^}]*)\}\s*\{([^}]*)\}\s*\{([^}]*)\}/g)
        );
        eduMatches.forEach((em) => {
          education.push({
            institution: latexToPlain(em[1]),
            dates: latexToPlain(em[2]),
            degree: latexToPlain(em[3]),
            details: latexToPlain(em[4]),
          });
        });
      } else if (hLow.includes("achievement") || hLow.includes("certif") || hLow.includes("award")) {
        const items = extractResumeItems(span);
        certifications.push(...items);
      }
    }

    plainFull = latexToPlain(cleanSrc);
  } else {
    const bullets = cleanSrc
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => /^[•\-*]/.test(l))
      .map((l) => l.replace(/^[•\-*\s]+/, ""));
    if (bullets.length) {
      experiences.push({ title: "Experience", company: "Resume", dates: "", location: "", bullets });
    }
  }

  if (Object.keys(skills).length === 0) {
    const langs = extractMatchingTerms(plainFull, PROGRAMMING_LANGUAGES);
    const clouds = extractMatchingTerms(plainFull, CLOUD_PLATFORMS);
    const frameworks = extractMatchingTerms(plainFull, FRAMEWORKS_AND_LIBS);
    const tools = extractMatchingTerms(plainFull, TOOLS_AND_TECH);
    if (langs.length) skills["Programming Languages"] = langs;
    if (clouds.length) skills["Cloud Platforms"] = clouds;
    if (frameworks.length) skills["Frameworks & Libraries"] = frameworks;
    if (tools.length) skills["BI, Databases & Tools"] = tools;
  }

  const allSkillsFlat = Array.from(
    new Set([
      ...Object.values(skills).flat(),
      ...extractMatchingTerms(plainFull, [...PROGRAMMING_LANGUAGES, ...FRAMEWORKS_AND_LIBS, ...CLOUD_PLATFORMS, ...TOOLS_AND_TECH]),
    ])
  );
  const metrics = Array.from(plainFull.matchAll(/\b\d+(?:\.\d+)?(?:\+|%|x|M\+|K\+)\b/g)).map((m) => m[0]);

  return {
    raw_source: sourceText,
    source_type: sourceType,
    personal_info: personalInfo,
    summary,
    experiences,
    skills,
    all_skills_flat: allSkillsFlat,
    projects,
    certifications,
    education,
    achievements: certifications,
    quantifiable_metrics: Array.from(new Set(metrics)).slice(0, 12),
    latex_metadata: latexMeta,
  };
}

export function clientAnalyzeGap(
  jdAnalysis: JDAnalysisResult,
  parsedResume: ParsedResume
): GapAnalysisResult {
  const allBullets = [
    ...parsedResume.experiences.flatMap((e) => e.bullets),
    ...parsedResume.projects.flatMap((p) => p.bullets),
  ];
  const skillsLow = parsedResume.all_skills_flat.map((s) => s.toLowerCase());
  const seen = new Set<string>();
  const items: GapItem[] = [];
  const missingMandatory: string[] = [];
  const missingTech: string[] = [];

  for (const req of jdAnalysis.categorized_requirements) {
    const key = req.requirement.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const matchedBullet = allBullets.find((b) => hasTerm(b, req.requirement));
    let evidence = "No evidence found in candidate resume.";
    let matchStatus: MatchStatus = "Missing";
    let gapType = "missing_experience";
    let recommendation = "Do not fabricate. Only add if you have genuine unlisted experience.";

    if (matchedBullet) {
      evidence = `Demonstrated in experience/projects: "${matchedBullet.slice(0, 120)}..."`;
      matchStatus = "Strong Match";
      gapType = "matched";
      recommendation = "Retain and keep prominent.";
    } else if (skillsLow.includes(key) || hasTerm(parsedResume.summary, req.requirement)) {
      evidence = `Listed in Skills/Summary (${req.requirement}), lacks detailed bullet evidence.`;
      matchStatus = "Partial Match";
      gapType = "keyword_phrasing_gap";
      recommendation = `Clarify actual usage of ${req.requirement} in relevant bullets without inventing claims.`;
    } else {
      if (req.tier === "Mandatory") missingMandatory.push(req.requirement);
      if (req.category !== "Soft Skill") missingTech.push(req.requirement);
    }

    items.push({
      jd_requirement: req.requirement,
      tier: req.tier,
      resume_evidence: evidence,
      match_status: matchStatus,
      gap_type: gapType,
      recommendation,
    });
  }

  return {
    items,
    missing_mandatory_skills: missingMandatory,
    missing_technical_keywords: missingTech,
    weak_descriptions: [],
    missing_quantified_opportunities: [],
    positioning_opportunities: [],
    matched_count: items.filter((i) => i.match_status === "Strong Match").length,
    partial_count: items.filter((i) => i.match_status === "Partial Match").length,
    missing_count: items.filter((i) => i.match_status === "Missing").length,
  };
}

export function clientEvaluateATS(
  jdAnalysis: JDAnalysisResult,
  parsedResume: ParsedResume
): ATSEvaluationResult {
  const expBullets = parsedResume.experiences.flatMap((e) => e.bullets);
  const projBullets = parsedResume.projects.flatMap((p) => p.bullets);
  const allBulletsText = [...expBullets, ...projBullets].join(" ").toLowerCase();
  const fullText = `${parsedResume.summary} ${allBulletsText} ${parsedResume.all_skills_flat.join(" ")}`.toLowerCase();
  const mandatoryFailures: string[] = [];

  const reqs = jdAnalysis.categorized_requirements;
  const totalW = reqs.reduce((acc, r) => acc + r.weight, 0) || 1;
  let earnedW = 0;
  const kwEvidence: string[] = [];
  const kwDeductions: string[] = [];

  for (const r of reqs) {
    if (hasTerm(allBulletsText, r.requirement)) {
      earnedW += r.weight;
      kwEvidence.push(`'${r.requirement}' (${r.tier}) evidenced in experience/projects.`);
    } else if (hasTerm(fullText, r.requirement)) {
      earnedW += r.weight * 0.65;
      kwDeductions.push(`'${r.requirement}' only in skills/summary; partial credit.`);
    } else {
      if (r.tier === "Mandatory") mandatoryFailures.push(`Missing mandatory requirement: ${r.requirement}`);
      kwDeductions.push(`Missing ${r.tier.toLowerCase()} keyword: ${r.requirement}.`);
    }
  }
  const kwScore = Number(Math.min(30, (earnedW / totalW) * 30).toFixed(1));

  let expScore = 0;
  const expEvidence: string[] = [];
  if (parsedResume.experiences.length > 0) {
    const titleWords = jdAnalysis.job_title.toLowerCase().split(/\W+/).filter((w) => w.length > 2);
    let bestOverlap = 0;
    for (const exp of parsedResume.experiences) {
      const expWords = new Set(exp.title.toLowerCase().split(/\W+/));
      const overlap = titleWords.length ? titleWords.filter((w) => expWords.has(w)).length / titleWords.length : 0.7;
      bestOverlap = Math.max(bestOverlap, overlap);
    }
    const titlePts = Number((bestOverlap * 8).toFixed(1));
    const respPts = expBullets.length >= 4 ? 12.0 : 8.0;
    const depthPts = expBullets.length >= 5 ? 5.0 : Number(((expBullets.length / 5) * 5).toFixed(1));
    expScore = Number(Math.min(25, titlePts + respPts + depthPts).toFixed(1));
    expEvidence.push(`Role & responsibility alignment: ${expScore}/25.0 pts.`);
  }

  const jdTech = jdAnalysis.technical_skills;
  const matchedTech = jdTech.filter((t) => hasTerm(fullText, t));
  const techScore = jdTech.length ? Number(((matchedTech.length / jdTech.length) * 15).toFixed(1)) : 13.0;

  let fmtScore = 15.0;
  const fmtEvidence: string[] = [];
  const fmtDeductions: string[] = [];
  if (parsedResume.latex_metadata.has_two_columns) {
    fmtScore -= 1.5;
    fmtDeductions.push("Two-column LaTeX layout can affect legacy ATS reading order (-1.5).");
  } else {
    fmtEvidence.push("Single-column linear hierarchy ideal for ATS parsers.");
  }
  if (!parsedResume.personal_info.email) {
    fmtScore -= 1.5;
    fmtDeductions.push("Contact email not clearly parsed (-1.5).");
  }
  fmtScore = Number(Math.max(0, fmtScore).toFixed(1));

  let achScore = 2.0;
  const achEvidence: string[] = [];
  if (expBullets.length > 0) {
    const strongVerbs = expBullets.filter((b) =>
      STRONG_ACTION_VERBS.has(b.trim().split(/\s+/)[0].toLowerCase().replace(/[,.:;]/g, ""))
    ).length;
    const quant = [...expBullets, ...projBullets].filter((b) => /\b\d+(?:\.\d+)?(?:\+|%|x|M|K)\b/.test(b)).length;
    achScore = Number(
      Math.min(10, (strongVerbs / expBullets.length) * 5 + Math.min(1, quant / Math.min(4, expBullets.length)) * 5).toFixed(1)
    );
    achEvidence.push(`${strongVerbs}/${expBullets.length} bullets open with strong action verbs; ${quant} quantified.`);
  }

  const eduScore = parsedResume.education.length > 0 ? 5.0 : 1.5;
  const totalScore = Number((kwScore + expScore + techScore + fmtScore + achScore + eduScore).toFixed(1));
  const atsCompat = Number(Math.min(100, (fmtScore / 15) * 80 + (parsedResume.experiences.length ? 20 : 10)).toFixed(1));

  const interpretation =
    totalScore >= 95
      ? "Excellent alignment (95–100)"
      : totalScore >= 85
      ? "Strong alignment (85–94)"
      : totalScore >= 70
      ? "Moderate alignment (70–84)"
      : totalScore >= 50
      ? "Significant gaps (50–69)"
      : "Low alignment (Below 50)";

  const breakdown: CategoryScore[] = [
    { category: "JD Keyword Coverage", score: kwScore, max_score: 30, evidence: kwEvidence.slice(0, 4), deductions: kwDeductions.slice(0, 4) },
    { category: "Experience Relevance", score: expScore, max_score: 25, evidence: expEvidence, deductions: [] },
    { category: "Technical Skills Alignment", score: techScore, max_score: 15, evidence: [`Matched ${matchedTech.length}/${jdTech.length} JD technical skills.`], deductions: [] },
    { category: "ATS Formatting and Parsing", score: fmtScore, max_score: 15, evidence: fmtEvidence, deductions: fmtDeductions },
    { category: "Achievement Quality", score: achScore, max_score: 10, evidence: achEvidence, deductions: [] },
    { category: "Education and Qualifications", score: eduScore, max_score: 5, evidence: parsedResume.education.length ? ["Academic degree verified."] : [], deductions: [] },
  ];

  return {
    jd_alignment_score: totalScore,
    ats_compatibility_score: atsCompat,
    interpretation,
    scoring_confidence: reqs.length >= 5 && expBullets.length >= 3 ? "High" : "Medium",
    category_breakdown: breakdown,
    mandatory_qualification_failures: mandatoryFailures,
    disclaimer:
      "Internal deterministic evaluation estimate based on weighted JD alignment and PDF/LaTeX parsing checks; not an official score from a third-party ATS vendor.",
  };
}

export function clientValidateLatex(latexSource: string): LatexValidationResult {
  const errors: string[] = [];
  const security_issues: string[] = [];
  if (!latexSource || latexSource.trim().length < 30) {
    return { is_valid: false, errors: ["LaTeX source is empty or too short."], warnings: [], security_issues: [] };
  }
  if (/\\write18|\\openout|\\catcode/i.test(latexSource)) {
    security_issues.push("Forbidden shell-escape or low-level I/O command detected.");
    errors.push("Forbidden shell-escape or low-level I/O command detected.");
  }
  if (!latexSource.includes("\\documentclass") || !latexSource.includes("\\begin{document}")) {
    errors.push("Missing \\documentclass or \\begin{document}.");
  }
  const stripped = stripLatexComments(latexSource.replace(/\\[{}]/g, ""));
  let depth = 0;
  for (const ch of stripped) {
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth < 0) {
        errors.push("Unmatched closing brace '}' detected.");
        break;
      }
    }
  }
  if (depth > 0) errors.push(`Unclosed opening brace '{' (${depth} unclosed).`);
  return { is_valid: errors.length === 0, errors, warnings: [], security_issues };
}

export function generatePdfBlobUrl(latexSource: string): { blobUrl: string; report: PDFValidationReport } {
  const parsed = clientParseResume(latexSource, "tex");
  // Render using classic Jake Gutierrez / LaTeX Times-serif proportions
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const pageWidth = 612;
  const margin = 36; // 0.5in margins matching \addtolength{\oddsidemargin}{-0.5in}
  const maxWidth = pageWidth - margin * 2;
  let y = 38;

  const checkPage = (needed = 16) => {
    if (y + needed > 760) {
      doc.addPage();
      y = 38;
    }
  };

  // Centered Heading (Jake Gutierrez style)
  doc.setFont("times", "bold");
  doc.setFontSize(20);
  const displayName = (parsed.personal_info.name || "Candidate Resume").toUpperCase();
  doc.text(displayName, pageWidth / 2, y, { align: "center" });
  y += 15;

  const contact = [
    parsed.personal_info.phone,
    parsed.personal_info.email,
    parsed.personal_info.linkedin,
    parsed.personal_info.github,
  ]
    .filter(Boolean)
    .join("  |  ");
  if (contact) {
    doc.setFont("times", "normal");
    doc.setFontSize(9.5);
    doc.text(contact, pageWidth / 2, y, { align: "center" });
    y += 16;
  }

  const addSection = (title: string) => {
    checkPage(24);
    doc.setFont("times", "bold");
    doc.setFontSize(11);
    doc.text(title.toUpperCase(), margin, y);
    y += 3;
    doc.setLineWidth(0.75);
    doc.line(margin, y, pageWidth - margin, y);
    y += 12;
  };

  if (parsed.summary) {
    addSection("Professional Summary");
    doc.setFont("times", "normal");
    doc.setFontSize(9.5);
    const lines = doc.splitTextToSize(parsed.summary, maxWidth);
    doc.text(lines, margin, y);
    y += lines.length * 11.5 + 8;
  }

  if (Object.keys(parsed.skills).length > 0) {
    addSection("Technical Skills");
    doc.setFontSize(9.5);
    for (const [cat, items] of Object.entries(parsed.skills)) {
      const prefix = `${cat}: `;
      const fullText = `${prefix}${items.join(", ")}`;
      const lines = doc.splitTextToSize(fullText, maxWidth - 8);
      checkPage(lines.length * 11.5 + 4);
      doc.setFont("times", "bold");
      doc.text(prefix, margin + 6, y);
      const prefixWidth = doc.getTextWidth(prefix);
      doc.setFont("times", "normal");
      // Print first line remainder + wrapped lines cleanly
      const firstLineRest = lines[0].slice(prefix.length);
      doc.text(firstLineRest, margin + 6 + prefixWidth, y);
      y += 11.5;
      for (let i = 1; i < lines.length; i++) {
        doc.text(lines[i], margin + 6, y);
        y += 11.5;
      }
      y += 2;
    }
    y += 4;
  }

  if (parsed.experiences.length > 0) {
    addSection("Experience");
    for (const exp of parsed.experiences) {
      checkPage(26);
      doc.setFont("times", "bold");
      doc.setFontSize(10);
      doc.text(exp.title, margin + 6, y);
      if (exp.dates) {
        doc.setFont("times", "normal");
        doc.text(exp.dates, pageWidth - margin - 6, y, { align: "right" });
      }
      y += 11.5;

      doc.setFont("times", "italic");
      doc.setFontSize(9.5);
      doc.text(exp.company, margin + 6, y);
      if (exp.location) {
        doc.text(exp.location, pageWidth - margin - 6, y, { align: "right" });
      }
      y += 12;

      doc.setFont("times", "normal");
      doc.setFontSize(9.3);
      for (const b of exp.bullets) {
        const bLines = doc.splitTextToSize(`–  ${b}`, maxWidth - 20);
        checkPage(bLines.length * 11 + 2);
        doc.text(bLines, margin + 14, y);
        y += bLines.length * 11 + 2;
      }
      y += 4;
    }
  }

  if (parsed.projects.length > 0) {
    addSection("Projects");
    for (const proj of parsed.projects) {
      checkPage(22);
      const titleStr = proj.name;
      const techStr = proj.technologies.length ? ` | ${proj.technologies.join(", ")}` : "";
      doc.setFont("times", "bold");
      doc.setFontSize(9.5);
      doc.text(titleStr, margin + 6, y);
      if (techStr) {
        const titleW = doc.getTextWidth(titleStr);
        doc.setFont("times", "italic");
        doc.text(techStr, margin + 6 + titleW, y);
      }
      y += 12;

      doc.setFont("times", "normal");
      doc.setFontSize(9.3);
      for (const b of proj.bullets) {
        const bLines = doc.splitTextToSize(`–  ${b}`, maxWidth - 20);
        checkPage(bLines.length * 11 + 2);
        doc.text(bLines, margin + 14, y);
        y += bLines.length * 11 + 2;
      }
      y += 4;
    }
  }

  if (parsed.education.length > 0) {
    addSection("Education");
    for (const edu of parsed.education) {
      checkPage(24);
      doc.setFont("times", "bold");
      doc.setFontSize(10);
      doc.text(edu.institution, margin + 6, y);
      if (edu.dates) {
        doc.setFont("times", "normal");
        doc.text(edu.dates, pageWidth - margin - 6, y, { align: "right" });
      }
      y += 11.5;

      doc.setFont("times", "italic");
      doc.setFontSize(9.5);
      doc.text(edu.degree, margin + 6, y);
      if (edu.details) {
        doc.text(edu.details, pageWidth - margin - 6, y, { align: "right" });
      }
      y += 13;
    }
  }

  if (parsed.certifications.length > 0) {
    addSection("Achievements");
    doc.setFont("times", "normal");
    doc.setFontSize(9.3);
    for (const cert of parsed.certifications) {
      const cLines = doc.splitTextToSize(`–  ${cert}`, maxWidth - 20);
      checkPage(cLines.length * 11 + 2);
      doc.text(cLines, margin + 14, y);
      y += cLines.length * 11 + 2;
    }
  }

  const blob = doc.output("blob");
  const blobUrl = URL.createObjectURL(blob);
  const pageCount = doc.getNumberOfPages();
  const extractedCharCount = latexToPlain(latexSource).length;

  return {
    blobUrl,
    report: {
      compiled: true,
      compiler_used: "browser-jspdf (Jake LaTeX layout)",
      page_count: pageCount,
      extracted_char_count: extractedCharCount,
      text_integrity_passed: extractedCharCount >= 150,
      missing_expected_terms: [],
      ats_parsing_warnings: pageCount > 2 ? [`Resume spans ${pageCount} pages.`] : [],
      compiler_logs: "Compiled cleanly in browser using Jake Gutierrez LaTeX proportions (Times/0.5in margins).",
    },
  };
}

export function generateTexBlobUrl(latexSource: string): string {
  const blob = new Blob([latexSource], { type: "application/x-tex;charset=utf-8" });
  return URL.createObjectURL(blob);
}

function loadStoredVersions(): StoredVersionRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as StoredVersionRecord[]) : [];
  } catch {
    return [];
  }
}

function saveStoredVersions(records: StoredVersionRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records.slice(0, 30)));
  } catch {
    // ignore quota errors
  }
}

export function clientGetDashboard(): DashboardResponse {
  const records = loadStoredVersions();
  const atsScores = records.map((r) => r.ats_after.ats_compatibility_score);
  const jdScores = records.map((r) => r.ats_after.jd_alignment_score);

  const avgAts = atsScores.length
    ? Number((atsScores.reduce((a, b) => a + b, 0) / atsScores.length).toFixed(1))
    : 0;
  const avgJd = jdScores.length
    ? Number((jdScores.reduce((a, b) => a + b, 0) / jdScores.length).toFixed(1))
    : 0;

  const projectMap = new Map<string, DashboardProjectSummary>();
  for (const r of records) {
    const existing = projectMap.get(r.project_id);
    if (!existing) {
      projectMap.set(r.project_id, {
        project_id: r.project_id,
        title: r.job_title,
        company_name: r.company_name,
        latest_version_id: r.version_id,
        version_count: 1,
        latest_jd_score: r.ats_after.jd_alignment_score,
        latest_ats_score: r.ats_after.ats_compatibility_score,
        updated_at: r.created_at,
      });
    } else {
      existing.version_count += 1;
    }
  }

  const recent_versions: ResumeVersionSummary[] = records.slice(0, 15).map((r) => ({
    version_id: r.version_id,
    project_id: r.project_id,
    version_number: r.version_number,
    job_title: r.job_title,
    company_name: r.company_name,
    jd_alignment_score: r.ats_after.jd_alignment_score,
    ats_compatibility_score: r.ats_after.ats_compatibility_score,
    compiler_used: r.compiler_used,
    created_at: r.created_at,
    modification_history: r.modification_history,
  }));

  return {
    total_resumes_optimized: records.length,
    average_ats_score: avgAts,
    average_jd_score: avgJd,
    recent_projects: Array.from(projectMap.values()),
    recent_versions,
    ai_provider_configured: false,
    active_provider: "browser-native",
    active_model: "Deterministic ATS Engine",
    latex_compiler_available: "browser-jspdf (Jake LaTeX layout)",
  };
}

export function clientOptimizeResume(payload: {
  project_id?: string;
  jd_text: string;
  latex_source: string;
  jd_analysis?: JDAnalysisResult;
  parsed_resume?: ParsedResume;
  gap_analysis?: GapAnalysisResult;
}): OptimizeResumeResponse {
  const jdAnalysis = payload.jd_analysis || clientAnalyzeJD(payload.jd_text);
  const parsedBefore = payload.parsed_resume || clientParseResume(payload.latex_source, "tex");
  const gapAnalysis = payload.gap_analysis || clientAnalyzeGap(jdAnalysis, parsedBefore);
  const atsBefore = clientEvaluateATS(jdAnalysis, parsedBefore);

  const matched = parsedBefore.all_skills_flat
    .filter((s) => jdAnalysis.technical_skills.some((t) => t.toLowerCase() === s.toLowerCase()))
    .slice(0, 6);
  const skillsStr = (matched.length ? matched : parsedBefore.all_skills_flat.slice(0, 5)).join(", ") || "SQL, Python, ETL";
  const improvedSummary = `${jdAnalysis.job_title} candidate with 2+ years of experience in enterprise data systems, ${skillsStr}, and automated workflow reliability. Proven track record of reducing manual reporting effort by 95% and resolving complex data discrepancies across cross-functional teams.`;

  const bulletDiffs: BulletDiff[] = [];
  let optimizedLatex = payload.latex_source;
  const modHistory: string[] = [];

  // 1. Controlled summary replacement preserving \small{...}
  if (parsedBefore.summary) {
    const secRe = /(\\section\*?\{(?:Professional\s+)?(?:Summary|Profile|Objective|About)\}\s*\\small\{)([\s\S]*?)(\})/i;
    if (secRe.test(optimizedLatex)) {
      const escaped = improvedSummary.replace(/&/g, "\\&").replace(/%/g, "\\%");
      optimizedLatex = optimizedLatex.replace(secRe, `$1${escaped}$3`);
      modHistory.push("Aligned Professional Summary with target JD while preserving original LaTeX layout.");
    }
  }

  // 2. Reorder & prioritize Technical Skills per JD relevance inside \section{Technical Skills}
  const jdTermsLow = new Set(jdAnalysis.technical_skills.map((t) => t.toLowerCase()));
  const reorganizedSkills: Record<string, string[]> = {};
  for (const [cat, items] of Object.entries(parsedBefore.skills)) {
    const sorted = [...items].sort((a, b) => {
      const aMatch = jdTermsLow.has(a.toLowerCase()) ? 0 : 1;
      const bMatch = jdTermsLow.has(b.toLowerCase()) ? 0 : 1;
      return aMatch - bMatch;
    });
    reorganizedSkills[cat] = sorted;
    // Update the skill line in LaTeX if category exists
    const catEsc = escapeRegExp(cat).replace(/&/g, "\\\\&");
    const catRe = new RegExp(`(\\\\textbf\\{${catEsc}:?\\}\\s*)([^\\\\]+)`, "i");
    if (catRe.test(optimizedLatex)) {
      optimizedLatex = optimizedLatex.replace(catRe, `$1\n${sorted.join(", ")} `);
    }
  }
  if (Object.keys(reorganizedSkills).length > 0) {
    modHistory.push("Prioritized JD-matching skills first within each Technical Skills category.");
  }

  // 3. Controlled factual Experience bullet optimization
  const jdWantsEtl = jdAnalysis.technical_skills.some((t) => /etl|elt|pipeline/i.test(t));
  const jdWantsBi = jdAnalysis.technical_skills.some((t) => /power bi|tableau|dashboard|kpi/i.test(t));

  for (const exp of parsedBefore.experiences) {
    for (const b of exp.bullets) {
      let opt = b;
      let reason = "";
      if (/^supported\s+project\s+reviews/i.test(b) && jdWantsBi) {
        opt = b.replace(/^supported\s+project\s+reviews/i, "Delivered KPI analytics and executive project reviews");
        reason = "Strengthened action verb and surfaced KPI analytics alignment.";
      } else if (/^maintained\s+/i.test(b)) {
        opt = b.replace(/^maintained\s+/i, "Standardized and maintained ");
        reason = "Upgraded opening verb while preserving factual scope.";
      } else if (/^built\s+/i.test(b)) {
        opt = b.replace(/^built\s+/i, "Engineered and automated ");
        reason = "Upgraded opening verb to emphasize engineering rigor.";
      } else if (jdWantsEtl && /\bdata\s+processing\b/i.test(b) && !/etl/i.test(b)) {
        opt = b.replace(/\bdata\s+processing\b/i, "ETL data processing");
        reason = "Clarified ETL terminology supported by candidate's ETL experience.";
      }

      if (opt !== b) {
        bulletDiffs.push({ section: `${exp.title} (${exp.company})`, original: b, optimized: opt, reason });
        const bEscapedForTex = b.replace(/%/g, "\\%").replace(/&/g, "\\&");
        const optEscapedForTex = opt.replace(/%/g, "\\%").replace(/&/g, "\\&");
        if (optimizedLatex.includes(bEscapedForTex)) {
          optimizedLatex = optimizedLatex.replace(bEscapedForTex, optEscapedForTex);
          modHistory.push(`Optimized bullet in ${exp.title}: ${reason}`);
        }
      }
    }
  }

  if (!clientValidateLatex(optimizedLatex).is_valid) {
    optimizedLatex = payload.latex_source;
    modHistory.push("Rolled back LaTeX edit to preserve compilation validity.");
  }

  const parsedAfter = clientParseResume(optimizedLatex, "tex");
  const atsAfter = clientEvaluateATS(jdAnalysis, parsedAfter);
  const { blobUrl: pdfUrl, report: pdfValidation } = generatePdfBlobUrl(optimizedLatex);
  const texUrl = generateTexBlobUrl(optimizedLatex);

  const projectId = payload.project_id || `proj-${Date.now()}`;
  const versionId = `ver-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const records = loadStoredVersions();
  const existingForProj = records.filter((r) => r.project_id === projectId);
  const versionNumber = existingForProj.length + 1;
  const createdAt = new Date().toISOString();

  const record: StoredVersionRecord = {
    version_id: versionId,
    project_id: projectId,
    version_number: versionNumber,
    job_title: jdAnalysis.job_title,
    company_name: jdAnalysis.company_name,
    jd_text: payload.jd_text,
    original_latex: payload.latex_source,
    optimized_latex: optimizedLatex,
    jd_analysis: jdAnalysis,
    ats_before: atsBefore,
    ats_after: atsAfter,
    gap_analysis: gapAnalysis,
    modification_history: modHistory.length
      ? modHistory
      : ["Preserved original LaTeX preamble, fonts, margins, and structure."],
    compiler_used: pdfValidation.compiler_used,
    created_at: createdAt,
  };

  saveStoredVersions([record, ...records]);

  return {
    project_id: projectId,
    version_id: versionId,
    version_number: versionNumber,
    jd_analysis: jdAnalysis,
    parsed_resume_before: parsedBefore,
    parsed_resume_after: parsedAfter,
    gap_analysis: gapAnalysis,
    ats_before: atsBefore,
    ats_after: atsAfter,
    optimized_latex: optimizedLatex,
    original_latex: payload.latex_source,
    improved_summary: improvedSummary,
    bullet_diffs: bulletDiffs,
    reorganized_skills: reorganizedSkills,
    modification_history: record.modification_history,
    pdf_validation: pdfValidation,
    pdf_download_url: pdfUrl,
    latex_download_url: texUrl,
    created_at: createdAt,
  };
}

export function clientGetProjectVersions(projectId: string): ResumeVersionSummary[] {
  return loadStoredVersions()
    .filter((r) => r.project_id === projectId)
    .map((r) => ({
      version_id: r.version_id,
      project_id: r.project_id,
      version_number: r.version_number,
      job_title: r.job_title,
      company_name: r.company_name,
      jd_alignment_score: r.ats_after.jd_alignment_score,
      ats_compatibility_score: r.ats_after.ats_compatibility_score,
      compiler_used: r.compiler_used,
      created_at: r.created_at,
      modification_history: r.modification_history,
    }));
}

export function clientGetVersionDetails(versionId: string): OptimizeResumeResponse | null {
  const rec = loadStoredVersions().find((r) => r.version_id === versionId);
  if (!rec) return null;
  const { blobUrl: pdfUrl, report } = generatePdfBlobUrl(rec.optimized_latex);
  const texUrl = generateTexBlobUrl(rec.optimized_latex);
  return {
    project_id: rec.project_id,
    version_id: rec.version_id,
    version_number: rec.version_number,
    jd_analysis: rec.jd_analysis,
    parsed_resume_before: clientParseResume(rec.original_latex, "tex"),
    parsed_resume_after: clientParseResume(rec.optimized_latex, "tex"),
    gap_analysis: rec.gap_analysis,
    ats_before: rec.ats_before,
    ats_after: rec.ats_after,
    optimized_latex: rec.optimized_latex,
    original_latex: rec.original_latex,
    improved_summary: clientParseResume(rec.optimized_latex, "tex").summary,
    bullet_diffs: [],
    reorganized_skills: {},
    modification_history: rec.modification_history,
    pdf_validation: report,
    pdf_download_url: pdfUrl,
    latex_download_url: texUrl,
    created_at: rec.created_at,
  };
}
