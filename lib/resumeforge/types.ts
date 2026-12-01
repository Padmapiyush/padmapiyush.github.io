export type RequirementTier = "Mandatory" | "Important" | "Preferred" | "Optional";
export type MatchStatus = "Strong Match" | "Partial Match" | "Missing" | "Not Applicable";

export interface CategorizedRequirement {
  requirement: string;
  category: string;
  tier: RequirementTier;
  weight: number;
}

export interface JDAnalysisResult {
  job_title: string;
  company_name?: string | null;
  required_experience?: string | null;
  mandatory_qualifications: string[];
  preferred_qualifications: string[];
  technical_skills: string[];
  programming_languages: string[];
  frameworks: string[];
  cloud_platforms: string[];
  tools_and_technologies: string[];
  responsibilities: string[];
  soft_skills: string[];
  industry_keywords: string[];
  certifications: string[];
  education_requirements: string[];
  categorized_requirements: CategorizedRequirement[];
  analysis_mode: string;
}

export interface ExperienceEntry {
  title: string;
  company: string;
  dates: string;
  location: string;
  bullets: string[];
}

export interface ProjectEntry {
  name: string;
  technologies: string[];
  bullets: string[];
}

export interface EducationEntry {
  degree: string;
  institution: string;
  dates: string;
  details: string;
}

export interface LatexMetadata {
  is_latex: boolean;
  document_class?: string | null;
  packages: string[];
  custom_commands: string[];
  has_hyperlinks: boolean;
  has_two_columns: boolean;
  section_headings: string[];
}

export interface ParsedResume {
  raw_source: string;
  source_type: string;
  personal_info: Record<string, string>;
  summary: string;
  experiences: ExperienceEntry[];
  skills: Record<string, string[]>;
  all_skills_flat: string[];
  projects: ProjectEntry[];
  certifications: string[];
  education: EducationEntry[];
  achievements: string[];
  quantifiable_metrics: string[];
  latex_metadata: LatexMetadata;
}

export interface GapItem {
  jd_requirement: string;
  tier: RequirementTier;
  resume_evidence: string;
  match_status: MatchStatus;
  gap_type: string;
  recommendation: string;
}

export interface GapAnalysisResult {
  items: GapItem[];
  missing_mandatory_skills: string[];
  missing_technical_keywords: string[];
  weak_descriptions: string[];
  missing_quantified_opportunities: string[];
  positioning_opportunities: string[];
  matched_count: number;
  partial_count: number;
  missing_count: number;
}

export interface CategoryScore {
  category: string;
  score: number;
  max_score: number;
  evidence: string[];
  deductions: string[];
}

export interface ATSEvaluationResult {
  jd_alignment_score: number;
  ats_compatibility_score: number;
  interpretation: string;
  scoring_confidence: string;
  category_breakdown: CategoryScore[];
  mandatory_qualification_failures: string[];
  disclaimer: string;
}

export interface BulletDiff {
  section: string;
  original: string;
  optimized: string;
  reason: string;
}

export interface LatexValidationResult {
  is_valid: boolean;
  errors: string[];
  warnings: string[];
  security_issues: string[];
}

export interface PDFValidationReport {
  compiled: boolean;
  compiler_used: string;
  page_count: number;
  extracted_char_count: number;
  text_integrity_passed: boolean;
  missing_expected_terms: string[];
  ats_parsing_warnings: string[];
  compiler_logs: string;
  error_message?: string | null;
}

export interface OptimizeResumeResponse {
  project_id: string;
  version_id: string;
  version_number: number;
  jd_analysis: JDAnalysisResult;
  parsed_resume_before: ParsedResume;
  parsed_resume_after: ParsedResume;
  gap_analysis: GapAnalysisResult;
  ats_before: ATSEvaluationResult;
  ats_after: ATSEvaluationResult;
  optimized_latex: string;
  original_latex: string;
  improved_summary: string;
  bullet_diffs: BulletDiff[];
  reorganized_skills: Record<string, string[]>;
  modification_history: string[];
  pdf_validation: PDFValidationReport;
  pdf_download_url: string;
  latex_download_url: string;
  created_at: string;
}

export interface ResumeVersionSummary {
  version_id: string;
  project_id: string;
  version_number: number;
  job_title: string;
  company_name?: string | null;
  jd_alignment_score: number;
  ats_compatibility_score: number;
  compiler_used: string;
  created_at: string;
  modification_history: string[];
}

export interface DashboardProjectSummary {
  project_id: string;
  title: string;
  company_name?: string | null;
  latest_version_id: string;
  version_count: number;
  latest_jd_score: number;
  latest_ats_score: number;
  updated_at: string;
}

export interface DashboardResponse {
  total_resumes_optimized: number;
  average_ats_score: number;
  average_jd_score: number;
  recent_projects: DashboardProjectSummary[];
  recent_versions: ResumeVersionSummary[];
  ai_provider_configured: boolean;
  active_provider: string;
  active_model: string;
  latex_compiler_available: string;
}

export const SAMPLE_LATEX_RESUME = String.raw`\documentclass[letterpaper,11pt]{article}
\usepackage[empty]{fullpage}
\usepackage{titlesec}
\usepackage[hidelinks]{hyperref}
\newcommand{\resumeItem}[1]{\item\small{#1 \vspace{-2pt}}}
\newcommand{\resumeSubheading}[4]{\item \textbf{#1} \hfill #2 \\ \textit{#3} \hfill #4}

\begin{document}
\begin{center}
    \textbf{\Huge \scshape Padmapiyush Pathak} \\ \vspace{2pt}
    \small 9532683568 $|$ \href{mailto:thepadmapiyush@gmail.com}{thepadmapiyush@gmail.com} $|$
    \href{https://linkedin.com/in/padmapiyush}{linkedin.com/in/padmapiyush} $|$
    \href{https://github.com/padmapiyush}{github.com/padmapiyush}
\end{center}

\section{Professional Summary}
Data Analyst with experience turning raw data into Power BI dashboards, SQL models, and automated reporting workflows.

\section{Experience}
\begin{itemize}
\resumeSubheading{Data Analyst}{June 2025 -- Present}{IDEMIA Public Security}{Noida, India}
\begin{itemize}
\resumeItem{Designed and published over 20 Power BI dashboards, enhancing KPI visibility for multiple stakeholders.}
\resumeItem{Automated reporting workflows using SQL and Python, reducing manual effort by approximately 95\%.}
\resumeItem{Worked on Azure Data Factory and Databricks PySpark pipelines processing 10M+ daily records.}
\end{itemize}
\resumeSubheading{Data Analyst}{June 2024 -- May 2025}{IDEMIA}{Noida, India}
\begin{itemize}
\resumeItem{Created 7+ interactive dashboards in Power BI and Tableau, reducing manual reporting efforts by 40\%.}
\resumeItem{Led A/B testing initiatives optimizing vendor selection, achieving 12\% cost reduction and 8\% faster delivery timelines.}
\end{itemize}
\end{itemize}

\section{Technical Skills}
SQL, Python, PySpark, Power BI, DAX, Tableau, Azure Data Factory, Databricks, SQL Server, Excel, ETL/ELT, A/B Testing

\section{Education}
\begin{itemize}
\resumeSubheading{Galgotias College of Engineering and Technology}{2022 -- 2025}{Master of Computer Applications (MCA)}{Greater Noida}
\end{itemize}
\end{document}`;

export const SAMPLE_JD_TEXT = `Job Title: Senior Data & Analytics Engineer
Company: FinScale Analytics

Responsibilities:
- Design and maintain executive Power BI dashboards and centralized SQL reporting models.
- Architect and optimize ETL/ELT pipelines using Python, PySpark, Azure Data Factory, and Databricks.
- Lead statistical A/B testing initiatives to drive vendor cost optimization and faster delivery SLAs.
- Ensure upstream data quality and lineage across high-volume transactional databases.

Required Qualifications:
- 2+ years of hands-on experience with SQL, Python, and Power BI (DAX).
- Experience building automated ETL/ELT pipelines with Azure Data Factory or Databricks.
- Strong background in data modeling, KPI architecture, and stakeholder storytelling.

Preferred Qualifications:
- Experience with Tableau, SQL Server, Apache Airflow, or dbt.
- Bachelor's or Master's degree in Computer Science, Applications (MCA/BCA), or related field.`;
