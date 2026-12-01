from __future__ import annotations

from datetime import datetime
from enum import Enum
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class RequirementTier(str, Enum):
    MANDATORY = "Mandatory"
    IMPORTANT = "Important"
    PREFERRED = "Preferred"
    OPTIONAL = "Optional"


class MatchStatus(str, Enum):
    STRONG_MATCH = "Strong Match"
    PARTIAL_MATCH = "Partial Match"
    MISSING = "Missing"
    NOT_APPLICABLE = "Not Applicable"


class CategorizedRequirement(BaseModel):
    requirement: str
    category: str
    tier: RequirementTier
    weight: float = 1.0


class JDAnalyzeRequest(BaseModel):
    jd_text: str = Field(..., min_length=20, description="Complete job description text")


class JDAnalysisResult(BaseModel):
    job_title: str = "Target Role"
    company_name: Optional[str] = None
    required_experience: Optional[str] = None
    mandatory_qualifications: List[str] = Field(default_factory=list)
    preferred_qualifications: List[str] = Field(default_factory=list)
    technical_skills: List[str] = Field(default_factory=list)
    programming_languages: List[str] = Field(default_factory=list)
    frameworks: List[str] = Field(default_factory=list)
    cloud_platforms: List[str] = Field(default_factory=list)
    tools_and_technologies: List[str] = Field(default_factory=list)
    responsibilities: List[str] = Field(default_factory=list)
    soft_skills: List[str] = Field(default_factory=list)
    industry_keywords: List[str] = Field(default_factory=list)
    certifications: List[str] = Field(default_factory=list)
    education_requirements: List[str] = Field(default_factory=list)
    categorized_requirements: List[CategorizedRequirement] = Field(default_factory=list)
    analysis_mode: str = "deterministic"


class ExperienceEntry(BaseModel):
    title: str
    company: str
    dates: str = ""
    location: str = ""
    bullets: List[str] = Field(default_factory=list)
    raw_latex_span: Optional[str] = None


class ProjectEntry(BaseModel):
    name: str
    technologies: List[str] = Field(default_factory=list)
    bullets: List[str] = Field(default_factory=list)
    raw_latex_span: Optional[str] = None


class EducationEntry(BaseModel):
    degree: str
    institution: str
    dates: str = ""
    details: str = ""


class LatexMetadata(BaseModel):
    is_latex: bool = False
    document_class: Optional[str] = None
    packages: List[str] = Field(default_factory=list)
    custom_commands: List[str] = Field(default_factory=list)
    has_hyperlinks: bool = False
    has_two_columns: bool = False
    section_headings: List[str] = Field(default_factory=list)
    section_spans: Dict[str, str] = Field(default_factory=dict)


class ParsedResume(BaseModel):
    raw_source: str
    source_type: str = "tex"  # tex | pdf | txt
    personal_info: Dict[str, str] = Field(default_factory=dict)
    summary: str = ""
    experiences: List[ExperienceEntry] = Field(default_factory=list)
    skills: Dict[str, List[str]] = Field(default_factory=dict)
    all_skills_flat: List[str] = Field(default_factory=list)
    projects: List[ProjectEntry] = Field(default_factory=list)
    certifications: List[str] = Field(default_factory=list)
    education: List[EducationEntry] = Field(default_factory=list)
    achievements: List[str] = Field(default_factory=list)
    quantifiable_metrics: List[str] = Field(default_factory=list)
    latex_metadata: LatexMetadata = Field(default_factory=LatexMetadata)


class ResumeParseRequest(BaseModel):
    source_text: str = Field(..., min_length=20)
    source_type: str = "tex"


class GapItem(BaseModel):
    jd_requirement: str
    tier: RequirementTier
    resume_evidence: str
    match_status: MatchStatus
    gap_type: str  # "matched" | "keyword_phrasing_gap" | "missing_experience" | "not_applicable"
    recommendation: str


class GapAnalysisRequest(BaseModel):
    jd_analysis: JDAnalysisResult
    parsed_resume: ParsedResume


class GapAnalysisResult(BaseModel):
    items: List[GapItem] = Field(default_factory=list)
    missing_mandatory_skills: List[str] = Field(default_factory=list)
    missing_technical_keywords: List[str] = Field(default_factory=list)
    weak_descriptions: List[str] = Field(default_factory=list)
    missing_quantified_opportunities: List[str] = Field(default_factory=list)
    positioning_opportunities: List[str] = Field(default_factory=list)
    matched_count: int = 0
    partial_count: int = 0
    missing_count: int = 0


class CategoryScore(BaseModel):
    category: str
    score: float
    max_score: float
    evidence: List[str] = Field(default_factory=list)
    deductions: List[str] = Field(default_factory=list)


class ATSEvaluationResult(BaseModel):
    jd_alignment_score: float
    ats_compatibility_score: float
    interpretation: str
    scoring_confidence: str  # High | Medium | Low
    category_breakdown: List[CategoryScore] = Field(default_factory=list)
    mandatory_qualification_failures: List[str] = Field(default_factory=list)
    disclaimer: str = (
        "Internal deterministic evaluation estimate based on weighted JD alignment and PDF/LaTeX parsing checks; "
        "not an official score from a third-party ATS vendor."
    )


class ATSEvaluateRequest(BaseModel):
    jd_analysis: JDAnalysisResult
    parsed_resume: ParsedResume
    latex_source: Optional[str] = None
    extracted_pdf_text: Optional[str] = None


class BulletDiff(BaseModel):
    section: str
    original: str
    optimized: str
    reason: str


class OptimizeResumeRequest(BaseModel):
    project_id: Optional[str] = None
    jd_text: str
    latex_source: str
    jd_analysis: Optional[JDAnalysisResult] = None
    parsed_resume: Optional[ParsedResume] = None
    gap_analysis: Optional[GapAnalysisResult] = None
    provider: Optional[str] = None


class LatexValidationResult(BaseModel):
    is_valid: bool
    errors: List[str] = Field(default_factory=list)
    warnings: List[str] = Field(default_factory=list)
    security_issues: List[str] = Field(default_factory=list)


class LatexValidateRequest(BaseModel):
    latex_source: str


class LatexCompileRequest(BaseModel):
    project_id: Optional[str] = None
    version_id: Optional[str] = None
    latex_source: str
    expected_keywords: List[str] = Field(default_factory=list)


class PDFValidationReport(BaseModel):
    compiled: bool
    compiler_used: str
    page_count: int = 0
    extracted_char_count: int = 0
    text_integrity_passed: bool = False
    missing_expected_terms: List[str] = Field(default_factory=list)
    ats_parsing_warnings: List[str] = Field(default_factory=list)
    compiler_logs: str = ""
    error_message: Optional[str] = None


class OptimizeResumeResponse(BaseModel):
    project_id: str
    version_id: str
    version_number: int
    jd_analysis: JDAnalysisResult
    parsed_resume_before: ParsedResume
    parsed_resume_after: ParsedResume
    gap_analysis: GapAnalysisResult
    ats_before: ATSEvaluationResult
    ats_after: ATSEvaluationResult
    optimized_latex: str
    original_latex: str
    improved_summary: str
    bullet_diffs: List[BulletDiff] = Field(default_factory=list)
    reorganized_skills: Dict[str, List[str]] = Field(default_factory=dict)
    modification_history: List[str] = Field(default_factory=list)
    pdf_validation: PDFValidationReport
    pdf_download_url: str
    latex_download_url: str
    created_at: str


class ResumeVersionSummary(BaseModel):
    version_id: str
    project_id: str
    version_number: int
    job_title: str
    company_name: Optional[str] = None
    jd_alignment_score: float
    ats_compatibility_score: float
    compiler_used: str
    created_at: str
    modification_history: List[str] = Field(default_factory=list)


class DashboardProjectSummary(BaseModel):
    project_id: str
    title: str
    company_name: Optional[str] = None
    latest_version_id: str
    version_count: int
    latest_jd_score: float
    latest_ats_score: float
    updated_at: str


class DashboardResponse(BaseModel):
    total_resumes_optimized: int
    average_ats_score: float
    average_jd_score: float
    recent_projects: List[DashboardProjectSummary] = Field(default_factory=list)
    recent_versions: List[ResumeVersionSummary] = Field(default_factory=list)
    ai_provider_configured: bool
    active_provider: str
    active_model: str
    latex_compiler_available: str
