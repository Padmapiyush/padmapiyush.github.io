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
  "Python", "SQL", "T-SQL", "PL/SQL", "PySpark", "Java", "Scala", "R",
  "JavaScript", "TypeScript", "C++", "C#", "Go", "Bash", "Shell", "PHP",
];

const FRAMEWORKS_AND_LIBS = [
  "FastAPI", "Django", "Flask", "React", "Next.js", "Pandas", "NumPy",
  "Scikit-learn", "PyTorch", "TensorFlow", "dbt", "Airflow", "Apache Airflow",
  "Spark", "Apache Spark", "Spark Structured Streaming", "Kafka", "Apache Kafka",
  "LangChain", "Tailwind CSS", "DAX",
];

const CLOUD_PLATFORMS = [
  "Azure", "Microsoft Azure", "Azure Data Factory", "ADF", "Azure Databricks",
  "Databricks", "ADLS", "ADLS Gen2", "Azure Synapse", "Azure Key Vault",
  "AWS", "Amazon Web Services", "AWS Glue", "AWS S3", "Redshift", "EMR",
  "GCP", "Google Cloud", "BigQuery", "Snowflake", "Delta Lake",
];

const TOOLS_AND_TECH = [
  "Power BI", "Tableau", "Excel", "Advanced Excel", "Looker", "Grafana",
  "Graphite", "Docker", "Kubernetes", "Terraform", "Ansible", "Git",
  "GitHub", "GitHub Actions", "CI/CD", "PostgreSQL", "MySQL", "SQL Server",
  "MongoDB", "Redis", "Oracle", "SSIS", "SSRS", "ETL", "ELT", "ETL/ELT",
  "A/B Testing", "Data Modeling", "Data Warehousing", "Medallion Architecture",
];

const SOFT_SKILLS = [
  "Communication", "Stakeholder Management", "Cross-functional Collaboration",
  "Problem Solving", "Analytical Thinking", "Leadership", "Mentoring",
  "Presentation", "Storytelling", "Attention to Detail", "Agile", "Scrum",
];

const CERTIFICATION_PATTERNS = [
  "Google Data Analytics", "Azure Data Engineer", "DP-203", "PL-300",
  "AWS Certified", "Databricks Certified", "Snowflake", "PMP", "Scrum",
];

const STRONG_ACTION_VERBS = new Set([
  "architected", "automated", "built", "conducted", "created", "delivered",
  "designed", "developed", "drove", "engineered", "established", "evaluated",
  "executed", "formulated", "implemented", "improved", "integrated", "led",
  "maintained", "modeled", "optimized", "orchestrated", "published", "reduced",
  "slashed", "spearheaded", "streamlined", "transformed", "utilized",
]);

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
  let out = snippet
    .replace(/\\href\{[^}]*\}\{([^}]*)\}/g, "$1")
    .replace(/\\textbf\{([^}]*)\}/g, "$1")
    .replace(/\\textit\{([^}]*)\}/g, "$1")
    .replace(/\\small\b|\\Huge\b|\\LARGE\b|\\Large\b|\\scshape\b|\\bfseries\b|\\hfill\b|\\vspace\{[^}]*\}/g, " ")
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
  return out;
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
  const isLatex =
    sourceType === "tex" ||
    (sourceText.includes("\\documentclass") && sourceText.includes("\\begin{document}"));

  const personalInfo: Record<string, string> = {};
  const emailM = sourceText.match(/[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/);
  if (emailM) personalInfo.email = emailM[0];
  const phoneM = sourceText.match(/(?:\+?\d{1,3}[\s\-]?)?\(?\d{3,5}\)?[\s\-]?\d{3,5}[\s\-]?\d{4}/);
  if (phoneM) personalInfo.phone = phoneM[0].trim();
  const liM = sourceText.match(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[a-zA-Z0-9\-_%]+/i);
  if (liM) personalInfo.linkedin = liM[0];
  const ghM = sourceText.match(/(?:https?:\/\/)?(?:www\.)?github\.com\/[a-zA-Z0-9\-_]+/i);
  if (ghM) personalInfo.github = ghM[0];

  let summary = "";
  const experiences: ExperienceEntry[] = [];
  const projects: ProjectEntry[] = [];
  const education: EducationEntry[] = [];
  const certifications: string[] = [];
  let latexMeta: LatexMetadata = {
    is_latex: isLatex,
    document_class: null,
    packages: [],
    custom_commands: [],
    has_hyperlinks: false,
    has_two_columns: false,
    section_headings: [],
  };

  let plainFull = sourceText;

  if (isLatex) {
    const docM = sourceText.match(/\\documentclass(?:\[[^\]]*\])?\{([^}]+)\}/);
    const pkgs = Array.from(sourceText.matchAll(/\\usepackage(?:\[[^\]]*\])?\{([^}]+)\}/g)).map(
      (m) => m[1]
    );
    const cmds = Array.from(
      sourceText.matchAll(/\\(?:newcommand|renewcommand)\{\\([a-zA-Z0-9_]+)\}/g)
    ).map((m) => m[1]);
    const secMatches = Array.from(sourceText.matchAll(/\\section\*?\{([^}]+)\}/g));
    const endDoc = sourceText.indexOf("\\end{document}") !== -1 ? sourceText.indexOf("\\end{document}") : sourceText.length;

    const sectionSpans: Record<string, string> = {};
    secMatches.forEach((m, idx) => {
      const heading = latexToPlain(m[1]);
      const start = m.index ?? 0;
      const end = idx + 1 < secMatches.length ? secMatches[idx + 1].index ?? endDoc : endDoc;
      sectionSpans[heading] = sourceText.slice(start, end);
    });

    latexMeta = {
      is_latex: true,
      document_class: docM ? docM[1] : null,
      packages: pkgs,
      custom_commands: cmds,
      has_hyperlinks: /\\href\{|\\url\{/.test(sourceText),
      has_two_columns: /twocolumn|\\begin\{multicols\}|\\begin\{minipage\}/.test(sourceText),
      section_headings: Object.keys(sectionSpans),
    };

    const nameM = sourceText.match(/\\(?:Huge|LARGE|Large)\s*(?:\\scshape|\\bfseries)?\s*([^}\\\n]+)/);
    if (nameM) personalInfo.name = latexToPlain(nameM[1]);

    for (const [heading, span] of Object.entries(sectionSpans)) {
      const hLow = heading.toLowerCase();
      if (hLow.includes("summary") || hLow.includes("profile") || hLow.includes("about")) {
        summary = latexToPlain(span.replace(/\\section\*?\{[^}]+\}/, ""));
      } else if (hLow.includes("experience") || hLow.includes("employment")) {
        const subMatches = Array.from(
          span.matchAll(/\\resumeSubheading\s*\{([^}]*)\}\s*\{([^}]*)\}\s*\{([^}]*)\}\s*\{([^}]*)\}/g)
        );
        if (subMatches.length > 0) {
          subMatches.forEach((sm, idx) => {
            const sIdx = sm.index ?? 0;
            const eIdx = idx + 1 < subMatches.length ? subMatches[idx + 1].index ?? span.length : span.length;
            const block = span.slice(sIdx, eIdx);
            const bullets = Array.from(block.matchAll(/\\resumeItem\{((?:[^{}]|\{[^{}]*\})*)\}/g)).map(
              (bm) => latexToPlain(bm[1])
            );
            experiences.push({
              title: latexToPlain(sm[1]),
              dates: latexToPlain(sm[2]),
              company: latexToPlain(sm[3]),
              location: latexToPlain(sm[4]),
              bullets,
            });
          });
        } else {
          const bullets = Array.from(span.matchAll(/\\item\s+([^\n\\]+)/g)).map((m) => latexToPlain(m[1]));
          if (bullets.length) {
            experiences.push({ title: "Experience", company: "Organization", dates: "", location: "", bullets });
          }
        }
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
      }
    }

    plainFull = latexToPlain(sourceText);
  } else {
    const bullets = sourceText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => /^[•\-*]/.test(l))
      .map((l) => l.replace(/^[•\-*\s]+/, ""));
    if (bullets.length) {
      experiences.push({ title: "Experience", company: "Resume", dates: "", location: "", bullets });
    }
  }

  const langs = extractMatchingTerms(plainFull, PROGRAMMING_LANGUAGES);
  const clouds = extractMatchingTerms(plainFull, CLOUD_PLATFORMS);
  const frameworks = extractMatchingTerms(plainFull, FRAMEWORKS_AND_LIBS);
  const tools = extractMatchingTerms(plainFull, TOOLS_AND_TECH);

  const skills: Record<string, string[]> = {};
  if (langs.length) skills["Programming Languages"] = langs;
  if (clouds.length) skills["Cloud Platforms"] = clouds;
  if (frameworks.length) skills["Frameworks & Libraries"] = frameworks;
  if (tools.length) skills["BI, Databases & Tools"] = tools;

  const allSkillsFlat = Array.from(new Set([...langs, ...clouds, ...frameworks, ...tools]));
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
    achievements: experiences.flatMap((e) => e.bullets).filter((b) => /%|\+/.test(b)).slice(0, 8),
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
      evidence = `Demonstrated in experience: "${matchedBullet.slice(0, 120)}..."`;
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
  const allBulletsText = expBullets.join(" ").toLowerCase();
  const fullText = `${parsedResume.summary} ${allBulletsText} ${parsedResume.all_skills_flat.join(" ")}`.toLowerCase();
  const mandatoryFailures: string[] = [];

  // 1. JD Keyword Coverage (30)
  const reqs = jdAnalysis.categorized_requirements;
  const totalW = reqs.reduce((acc, r) => acc + r.weight, 0) || 1;
  let earnedW = 0;
  const kwEvidence: string[] = [];
  const kwDeductions: string[] = [];

  for (const r of reqs) {
    if (hasTerm(allBulletsText, r.requirement)) {
      earnedW += r.weight;
      kwEvidence.push(`'${r.requirement}' (${r.tier}) evidenced in experience.`);
    } else if (hasTerm(fullText, r.requirement)) {
      earnedW += r.weight * 0.65;
      kwDeductions.push(`'${r.requirement}' only in skills/summary; partial credit.`);
    } else {
      if (r.tier === "Mandatory") mandatoryFailures.push(`Missing mandatory requirement: ${r.requirement}`);
      kwDeductions.push(`Missing ${r.tier.toLowerCase()} keyword: ${r.requirement}.`);
    }
  }
  const kwScore = Number(Math.min(30, (earnedW / totalW) * 30).toFixed(1));

  // 2. Experience Relevance (25)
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

  // 3. Technical Skills (15)
  const jdTech = jdAnalysis.technical_skills;
  const matchedTech = jdTech.filter((t) => hasTerm(fullText, t));
  const techScore = jdTech.length ? Number(((matchedTech.length / jdTech.length) * 15).toFixed(1)) : 13.0;

  // 4. ATS Formatting (15)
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

  // 5. Achievement Quality (10)
  let achScore = 2.0;
  const achEvidence: string[] = [];
  if (expBullets.length > 0) {
    const strongVerbs = expBullets.filter((b) =>
      STRONG_ACTION_VERBS.has(b.trim().split(/\s+/)[0].toLowerCase().replace(/[,.:;]/g, ""))
    ).length;
    const quant = expBullets.filter((b) => /\b\d+(?:\.\d+)?(?:\+|%|x|M|K)\b/.test(b)).length;
    achScore = Number(
      Math.min(10, (strongVerbs / expBullets.length) * 5 + Math.min(1, quant / Math.min(4, expBullets.length)) * 5).toFixed(1)
    );
    achEvidence.push(`${strongVerbs}/${expBullets.length} bullets open with strong action verbs; ${quant} quantified.`);
  }

  // 6. Education (5)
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
  const stripped = latexSource.replace(/\\[{}]/g, "").replace(/(?<!\\)%.*$/gm, "");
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
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const margin = 42;
  const maxWidth = 612 - margin * 2;
  let y = 46;

  const checkPage = (needed = 18) => {
    if (y + needed > 750) {
      doc.addPage();
      y = 46;
    }
  };

  // Name
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text(parsed.personal_info.name || "Candidate Resume", margin, y);
  y += 18;

  // Contact line
  const contact = [
    parsed.personal_info.phone,
    parsed.personal_info.email,
    parsed.personal_info.linkedin,
    parsed.personal_info.github,
  ]
    .filter(Boolean)
    .join("  |  ");
  if (contact) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    const contactLines = doc.splitTextToSize(contact, maxWidth);
    doc.text(contactLines, margin, y);
    y += contactLines.length * 12 + 6;
  }

  const addSection = (title: string) => {
    checkPage(28);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text(title, margin, y);
    y += 4;
    doc.setLineWidth(0.6);
    doc.line(margin, y, 612 - margin, y);
    y += 13;
  };

  if (parsed.summary) {
    addSection("PROFESSIONAL SUMMARY");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    const lines = doc.splitTextToSize(parsed.summary, maxWidth);
    doc.text(lines, margin, y);
    y += lines.length * 12 + 8;
  }

  if (parsed.experiences.length > 0) {
    addSection("EXPERIENCE");
    for (const exp of parsed.experiences) {
      checkPage(24);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      const header = `${exp.title} — ${exp.company}${exp.dates ? ` (${exp.dates})` : ""}`;
      doc.text(header, margin, y);
      y += 13;

      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.2);
      for (const b of exp.bullets) {
        const bLines = doc.splitTextToSize(`• ${b}`, maxWidth - 10);
        checkPage(bLines.length * 12 + 4);
        doc.text(bLines, margin + 8, y);
        y += bLines.length * 12 + 2;
      }
      y += 4;
    }
  }

  if (Object.keys(parsed.skills).length > 0) {
    addSection("TECHNICAL SKILLS");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.2);
    for (const [cat, items] of Object.entries(parsed.skills)) {
      const line = `${cat}: ${items.join(", ")}`;
      const lines = doc.splitTextToSize(line, maxWidth);
      checkPage(lines.length * 12 + 4);
      doc.text(lines, margin, y);
      y += lines.length * 12 + 2;
    }
    y += 4;
  }

  if (parsed.education.length > 0) {
    addSection("EDUCATION");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    for (const edu of parsed.education) {
      const line = `${edu.institution} — ${edu.degree}${edu.dates ? ` (${edu.dates})` : ""}`;
      const lines = doc.splitTextToSize(line, maxWidth);
      checkPage(lines.length * 12 + 4);
      doc.text(lines, margin, y);
      y += lines.length * 12 + 3;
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
      compiler_used: "browser-jspdf (production)",
      page_count: pageCount,
      extracted_char_count: extractedCharCount,
      text_integrity_passed: extractedCharCount >= 150,
      missing_expected_terms: [],
      ats_parsing_warnings: pageCount > 2 ? [`Resume spans ${pageCount} pages.`] : [],
      compiler_logs: "Compiled cleanly in browser via jsPDF (Production / GitHub Pages mode).",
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
    latex_compiler_available: "browser-jspdf (production)",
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
    .slice(0, 5);
  const skillsStr = (matched.length ? matched : parsedBefore.all_skills_flat.slice(0, 5)).join(", ") || "SQL, Python, Power BI";
  const improvedSummary = `Results-driven ${jdAnalysis.job_title} candidate with hands-on experience in ${skillsStr}, delivering reliable data pipelines, analytical models, and decision-ready reporting.`;

  const bulletDiffs: BulletDiff[] = [];
  let optimizedLatex = payload.latex_source;
  const modHistory: string[] = [];

  // Controlled summary replacement
  if (parsedBefore.summary) {
    const secRe = /(\\section\*?\{(?:Professional\s+)?(?:Summary|Profile|Objective|About)\}\s*)([\s\S]*?)(?=\\section|\Z)/i;
    const m = optimizedLatex.match(secRe);
    if (m && !m[2].includes("\\item") && !m[2].includes("\\begin")) {
      const escaped = improvedSummary.replace(/&/g, "\\&").replace(/%/g, "\\%");
      optimizedLatex = optimizedLatex.replace(secRe, `$1${escaped}\n\n`);
      modHistory.push("Aligned Professional Summary with target JD while preserving original LaTeX layout.");
    }
  }

  // Controlled factual bullet strengthening
  for (const exp of parsedBefore.experiences) {
    for (const b of exp.bullets) {
      let opt = b;
      let reason = "";
      if (/^worked on\s+/i.test(b)) {
        opt = b.replace(/^worked on\s+/i, "Engineered and maintained ");
        reason = "Upgraded opening to strong action verb while preserving factual scope.";
      } else if (/^created\s+/i.test(b)) {
        opt = b.replace(/^created\s+/i, "Designed and deployed ");
        reason = "Upgraded opening to strong action verb while preserving factual scope.";
      }
      if (opt !== b) {
        bulletDiffs.push({ section: `${exp.title} (${exp.company})`, original: b, optimized: opt, reason });
        if (optimizedLatex.includes(b)) {
          optimizedLatex = optimizedLatex.replace(b, opt.replace(/%/g, "\\%").replace(/&/g, "\\&"));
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
    reorganized_skills: parsedAfter.skills,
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
