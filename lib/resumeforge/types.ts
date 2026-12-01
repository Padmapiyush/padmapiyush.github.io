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
  demonstrated_skills?: string[];
  listed_only_skills?: string[];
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
  technical_skills_match: number;
  experience_relevance: number;
  mandatory_qualification_coverage: number;
  keyword_coverage_score?: number;
  interpretation: string;
  scoring_confidence: string;
  category_breakdown: CategoryScore[];
  mandatory_qualification_failures: string[];
  disclaimer: string;
}

export interface BulletDiff {
  id: string;
  section: string;
  original: string;
  optimized: string;
  reason: string;
  evidence_trace: string;
  factual_status: "verified" | "flagged";
  unsupported_flags: string[];
  accepted: boolean;
}

export interface AgentActivityRecord {
  agent_name: string;
  status: "completed" | "failed" | "skipped";
  duration_ms: number;
  summary: string;
  error?: string | null;
}

export interface FactualAuditResult {
  passed: boolean;
  approval_status?: "approved" | "needs_review";
  verified_bullets_count: number;
  flagged_unsupported_claims: string[];
  dropped_metrics: string[];
  repeated_content_warnings?: string[];
  keyword_stuffing_warnings?: string[];
  weak_verb_warnings?: string[];
  formatting_issues?: string[];
  notes: string[];
}

export interface OptimizationIterationRecord {
  iteration: number;
  score_before: number;
  score_after: number;
  actions_taken: string[];
  stop_reason?: string | null;
}

export interface KeywordAnalysisBreakdown {
  matched_mandatory: string[];
  matched_preferred: string[];
  partial: string[];
  missing: string[];
  contextual: string[];
}

export interface LatexValidationResult {
  is_valid: boolean;
  errors: string[];
  warnings: string[];
  security_issues: string[];
}

export interface PDFValidationReport {
  compiled: boolean;
  is_genuine_latex_compile: boolean;
  compiler_used: string;
  page_count: number;
  extracted_char_count: number;
  text_integrity_passed: boolean;
  missing_expected_terms: string[];
  ats_parsing_warnings: string[];
  template_limitations: string[];
  sections_verified?: string[];
  reading_order_ok?: boolean;
  missing_sections?: string[];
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
  original_summary: string;
  improved_summary: string;
  bullet_diffs: BulletDiff[];
  keyword_improvements: string[];
  keyword_analysis?: KeywordAnalysisBreakdown;
  skill_reordering_summary?: string[];
  project_reordering_summary?: string[];
  iterations?: OptimizationIterationRecord[];
  target_95_explanation?: string;
  reorganized_skills: Record<string, string[]>;
  modification_history: string[];
  agent_activity: AgentActivityRecord[];
  factual_audit: FactualAuditResult;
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
  technical_skills_match: number;
  experience_relevance: number;
  mandatory_qualification_coverage: number;
  compiler_used: string;
  pdf_compiled: boolean;
  pdf_error?: string | null;
  created_at: string;
  modification_history: string[];
  agent_activity: AgentActivityRecord[];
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

export const SAMPLE_LATEX_RESUME = String.raw`%-------------------------
% Resume in Latex
% Author : Jake Gutierrez
% Based off of: https://github.com/sb2nov/resume
% License : MIT
%------------------------

\documentclass[letterpaper,10pt]{article}

\usepackage{latexsym}
\usepackage[empty]{fullpage}
\usepackage{titlesec}
\usepackage{marvosym}
\usepackage[usenames,dvipsnames]{color}
\usepackage{verbatim}
\usepackage{enumitem}
\usepackage[hidelinks]{hyperref}
\usepackage{fancyhdr}
\usepackage[english]{babel}
\usepackage{tabularx}
\input{glyphtounicode}

\pagestyle{fancy}
\fancyhf{}
\fancyfoot{}
\renewcommand{\headrulewidth}{0pt}
\renewcommand{\footrulewidth}{0pt}

\addtolength{\oddsidemargin}{-0.5in}
\addtolength{\evensidemargin}{-0.5in}
\addtolength{\textwidth}{1in}
\addtolength{\topmargin}{-.5in}
\addtolength{\textheight}{1.0in}

\urlstyle{same}
\raggedbottom
\raggedright
\setlength{\tabcolsep}{0in}

\titleformat{\section}{
  \vspace{-4pt}\scshape\raggedright\large
}{}{0em}{}[\color{black}\titlerule \vspace{-5pt}]

\pdfgentounicode=1

\newcommand{\resumeItem}[1]{
  \item\small{
    #1
  }
}

\newcommand{\resumeSubheading}[4]{
  \item
  \begin{tabular*}{0.97\textwidth}[t]
    {l@{\extracolsep{\fill}}r}
    \textbf{#1} & #2 \\
    \textit{\small#3} & \textit{\small #4} \\
  \end{tabular*}\vspace{-5pt}
}

\newcommand{\resumeProjectHeading}[2]{
  \item
  \begin{tabular*}{0.97\textwidth}[t]
    {l@{\extracolsep{\fill}}r}
    \small #1 & \small #2 \\
  \end{tabular*}\vspace{-4pt}
}

\newcommand{\resumeSubHeadingListStart}{
  \begin{itemize}[
    leftmargin=0.15in,
    label={},
    itemsep=3pt,
    topsep=2pt,
    parsep=0pt,
    partopsep=0pt
  ]
}

\newcommand{\resumeSubHeadingListEnd}{
  \end{itemize}
}

\newcommand{\resumeItemListStart}{
  \begin{itemize}[
    leftmargin=0.22in,
    label=\textendash,
    itemsep=1pt,
    topsep=2pt,
    parsep=0pt,
    partopsep=0pt
  ]
}

\newcommand{\resumeItemListEnd}{
  \end{itemize}\vspace{-3pt}
}

\begin{document}

%----------HEADING----------
\begin{center}
    \textbf{\Huge \scshape Padmapiyush Pathak} \\ \vspace{1pt}
    \small +91 9532683568 $|$ 
    \href{mailto:thepadmapiyush@gmail.com}{\underline{thepadmapiyush@gmail.com}} $|$ 
    \faLinkedin\ \href{https://linkedin.com/in/padmapiyush}{\underline{linkedin.com/in/padmapiyush}} $|$
    \faGithub\ \href{https://github.com/padmapiyush}{\underline{github.com/padmapiyush}}
\end{center}

%-----------SUMMARY-----------
\section{Professional Summary}
 \small{Data Engineering Analyst with 2+ years of experience in enterprise data systems, SQL database operations, ETL workflows, data integration, and technical problem-solving. Hands-on experience with Microsoft SQL Server, Oracle, MySQL, PostgreSQL, Python, and Power Query. Skilled in SQL query optimization, data validation, troubleshooting data discrepancies, automating data workflows, and improving system reliability. Experienced in supporting enterprise business processes and collaborating with cross-functional technical teams to deliver effective solutions.}

%-----------PROGRAMMING SKILLS-----------
\section{Technical Skills}

\begin{itemize}[leftmargin=0.15in, label={}]
\small{\item{

\textbf{Databases \& SQL:}
Microsoft SQL Server, Oracle, MySQL, PostgreSQL, SQL Queries, Joins, Stored Procedures, Query Optimization \\

\textbf{ETL \& Data Integration:}
ETL Workflows, Batch Processing, Data Extraction, Data Transformation, Data Loading, Power Query, Data Validation \\

\textbf{Application Support \& Troubleshooting:}
ERP Support, Enterprise Application Support, Technical Troubleshooting, Root Cause Analysis, Incident Investigation, Issue Resolution, Data Reconciliation \\

\textbf{Web \& Application Technologies:}
Apache, Apache Tomcat, Java \\

\textbf{Programming \& Automation:}
Python, SQL, VBA, Pandas, NumPy, Power Automate, Excel VBA \\

\textbf{Enterprise Tools \& Documentation:}
Microsoft Power Platform, SharePoint, Microsoft Teams, Power BI Service, Technical Documentation, Stakeholder Coordination

}}
\end{itemize}

%-----------EXPERIENCE-----------
\section{Experience}
\resumeSubHeadingListStart

\resumeSubheading
{Data Engineering Analyst}{June 2024 -- Present}
{IDEMIA Public Security}{Noida, India}
\resumeItemListStart

\resumeItem{Developed and maintained SQL-based data integration and ETL workflows across Microsoft SQL Server, Oracle, MySQL, and PostgreSQL.}

\resumeItem{Independently investigated and resolved ETL failures, data refresh issues, and scheduled batch-processing problems to maintain data availability and reporting continuity.}

\resumeItem{Performed database troubleshooting using SQL queries, joins, and stored procedures to investigate data discrepancies and identify underlying issues.}

\resumeItem{Conducted root cause analysis and implemented corrective actions for data processing and transformation issues.}

\resumeItem{Developed Python and Power Query automation for recurring data extraction, transformation, and validation processes, reducing manual effort by approximately 95\%.}

\resumeItem{Implemented data validation and quality checks to identify inconsistencies and improve data reliability.}

\resumeItem{Supported enterprise procurement and contract management applications through data investigation, process troubleshooting, and automation.}

\resumeItem{Coordinated with technical teams and business stakeholders to investigate escalated issues, communicate progress, and facilitate timely resolution.}
\resumeItemListEnd

\resumeSubheading
{Data Analyst Apprentice}{Jan 2024 -- May 2024}
{IDEMIA}{Noida, India}
\resumeItemListStart

\resumeItem{Maintained project tracking repositories, reporting templates, and governance documentation supporting PMO operations.}

\resumeItem{Built automated Excel dashboards and reporting trackers using VBA and formulas to monitor project progress and delivery metrics.}

\resumeItem{Supported project reviews through data collection, KPI reporting, and documentation management.}

\resumeItem{Collaborated with stakeholders to improve reporting consistency and project documentation quality.}

\resumeItemListEnd

\resumeSubHeadingListEnd

%-----------PROJECTS-----------
\section{Projects}
\resumeSubHeadingListStart

  \resumeProjectHeading
    {\textbf{Enterprise Portfolio Data Integration \& Monitoring} \textbar{}
    \emph{SQL, Power Query, Power BI, DAX}}{}

  \resumeItemListStart
    \resumeItem{Developed an enterprise data integration solution consolidating project schedules, risks, resource allocation, and milestone data across 7--8 active projects.}
    \resumeItem{Designed and automated ETL workflows using Power Query to extract, transform, and validate data from multiple sources, improving reporting efficiency by 60\%.}
    \resumeItem{Implemented data validation checks and KPI monitoring to identify data inconsistencies, investigate discrepancies, and improve data reliability.}
    \resumeItem{Optimized data transformation and reporting workflows to provide consistent, centralized information for enterprise procurement operations.}
  \resumeItemListEnd

  \resumeProjectHeading
    {\textbf{Automated Procurement Risk Engine \& Supplier Analytics} \textbar{}
    \emph{Python, SQL Server, Pandas, Scikit-Learn, Power Automate}}{}

  \resumeItemListStart
    \resumeItem{Developed a Python-based machine learning classification model to evaluate supplier risk using delivery variance, financial indicators, and contract compliance data.}
    \resumeItem{Developed and optimized SQL Server stored procedures for automated data extraction, cleansing, validation, and feature engineering.}
    \resumeItem{Implemented automated data processing and exception alerts using Power Automate and Microsoft Teams to identify suppliers breaching predefined risk thresholds.}
    \resumeItem{Built a supplier monitoring solution with exception reporting, root cause analysis, and trend analysis to support risk investigation and operational decision-making.}
  \resumeItemListEnd

\resumeSubHeadingListEnd

%-----------EDUCATION-----------
\section{Education}
\resumeSubHeadingListStart

\resumeSubheading
{Galgotias College of Engineering and Technology}{Greater Noida, India}
{Master of Computer Applications (MCA)}{Oct 2022 -- Jun 2025}
\vspace{4pt}
\resumeSubheading
{Integral University}{Lucknow, India}
{Bachelor of Computer Applications (BCA)}{2019 -- 2022}

\resumeSubHeadingListEnd

%-----------------ACHIEVEMENTS-------------------
\section{Achievements}
\resumeSubHeadingListStart
\resumeItemListStart
  \resumeItem{Google Certified - Data Analyst Professional}
  \resumeItem{Snowflake Certified - Data Engineer Professional}
  \resumeItem{Star Employee Award - IDEMIA (Recognized for exceptional data validation and attention to detail)}
  \resumeItem{Spot Employee Award - IDEMIA (Awarded for operational excellence and cross-functional workflow optimization)}
\resumeItemListEnd
\resumeSubHeadingListEnd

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
