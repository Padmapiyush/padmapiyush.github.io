from __future__ import annotations

import json
import logging
import uuid
from pathlib import Path
from typing import Any, Dict, List

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from app.core.config import settings
from app.db.database import (
    get_dashboard_stats,
    get_project_versions,
    get_version_or_project_latest,
    init_db,
    save_project_and_version,
    update_version_compiled_artifacts,
)
from app.models.schemas import (
    ATSEvaluateRequest,
    ATSEvaluationResult,
    DashboardResponse,
    GapAnalysisRequest,
    GapAnalysisResult,
    JDAnalysisResult,
    JDAnalyzeRequest,
    LatexCompileRequest,
    LatexValidateRequest,
    LatexValidationResult,
    OptimizeResumeRequest,
    OptimizeResumeResponse,
    PDFValidationReport,
    ParsedResume,
    ResumeParseRequest,
    ResumeVersionSummary,
)
from app.services.ats_scorer import evaluate_ats_alignment
from app.services.gap_analyzer import analyze_resume_gaps
from app.services.jd_analyzer import analyze_job_description
from app.services.latex_compiler import (
    compile_and_validate_pdf,
    detect_available_latex_compiler,
    validate_latex_source,
)
from app.services.optimizer import optimize_resume_pipeline
from app.services.resume_parser import extract_text_from_pdf_bytes, parse_resume

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("resumeforge")

app = FastAPI(
    title="ResumeForge AI API",
    description="AI-Powered ATS Resume Optimization & LaTeX-to-PDF Generator",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list + ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup() -> None:
    init_db()
    settings.storage_path.mkdir(parents=True, exist_ok=True)


@app.get("/api/health")
def health_check() -> Dict[str, Any]:
    return {
        "status": "healthy",
        "service": "resumeforge-ai",
        "latex_compiler": detect_available_latex_compiler(),
        "ai_provider": settings.llm_provider,
        "ai_key_configured": settings.has_active_llm_key(),
    }


@app.get("/api/dashboard", response_model=DashboardResponse)
def get_dashboard() -> DashboardResponse:
    stats = get_dashboard_stats()
    return DashboardResponse(
        total_resumes_optimized=stats["total_resumes_optimized"],
        average_ats_score=stats["average_ats_score"],
        average_jd_score=stats["average_jd_score"],
        recent_projects=stats["recent_projects"],
        recent_versions=stats["recent_versions"],
        ai_provider_configured=settings.has_active_llm_key(),
        active_provider=settings.llm_provider,
        active_model=settings.openai_model,
        latex_compiler_available=detect_available_latex_compiler(),
    )


@app.post("/api/resume/upload")
async def upload_resume_or_jd_file(file: UploadFile = File(...)) -> Dict[str, Any]:
    if not file.filename:
        raise HTTPException(status_code=400, detail="No filename provided.")

    ext = Path(file.filename).suffix.lower()
    if ext not in (".tex", ".pdf", ".txt"):
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file format '{ext}'. Allowed formats: .tex, .pdf, .txt",
        )

    content_bytes = await file.read()
    max_bytes = settings.max_upload_size_mb * 1024 * 1024
    if len(content_bytes) > max_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"File exceeds maximum allowed size of {settings.max_upload_size_mb} MB.",
        )
    if len(content_bytes) == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    if ext == ".pdf":
        try:
            text = extract_text_from_pdf_bytes(content_bytes)
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Failed to extract text from PDF: {exc}")
        source_type = "pdf"
    else:
        try:
            text = content_bytes.decode("utf-8")
        except UnicodeDecodeError:
            text = content_bytes.decode("latin-1", errors="replace")
        source_type = "tex" if ext == ".tex" else "txt"

    return {
        "filename": file.filename,
        "source_type": source_type,
        "size_bytes": len(content_bytes),
        "content": text,
    }


@app.post("/api/resume/parse", response_model=ParsedResume)
def parse_resume_endpoint(payload: ResumeParseRequest) -> ParsedResume:
    return parse_resume(payload.source_text, source_type=payload.source_type)


@app.post("/api/jd/analyze", response_model=JDAnalysisResult)
def analyze_jd_endpoint(payload: JDAnalyzeRequest) -> JDAnalysisResult:
    return analyze_job_description(payload.jd_text)


@app.post("/api/resume/gap-analysis", response_model=GapAnalysisResult)
def gap_analysis_endpoint(payload: GapAnalysisRequest) -> GapAnalysisResult:
    return analyze_resume_gaps(payload.jd_analysis, payload.parsed_resume)


@app.post("/api/ats/evaluate", response_model=ATSEvaluationResult)
def ats_evaluate_endpoint(payload: ATSEvaluateRequest) -> ATSEvaluationResult:
    return evaluate_ats_alignment(
        jd_analysis=payload.jd_analysis,
        parsed_resume=payload.parsed_resume,
        latex_source=payload.latex_source,
        extracted_pdf_text=payload.extracted_pdf_text,
    )


@app.post("/api/latex/validate", response_model=LatexValidationResult)
def latex_validate_endpoint(payload: LatexValidateRequest) -> LatexValidationResult:
    return validate_latex_source(payload.latex_source)


@app.post("/api/latex/compile")
def latex_compile_endpoint(payload: LatexCompileRequest) -> Dict[str, Any]:
    val = validate_latex_source(payload.latex_source)
    if not val.is_valid:
        raise HTTPException(status_code=422, detail="; ".join(val.errors))

    ver_id = payload.version_id or str(uuid.uuid4())
    proj_id = payload.project_id or str(uuid.uuid4())
    out_dir = settings.storage_path / proj_id / ver_id
    out_dir.mkdir(parents=True, exist_ok=True)
    pdf_path = out_dir / "resume_optimized.pdf"
    tex_path = out_dir / "resume_optimized.tex"
    tex_path.write_text(payload.latex_source, encoding="utf-8")

    report, extracted_text = compile_and_validate_pdf(
        payload.latex_source,
        pdf_path,
        expected_keywords=payload.expected_keywords,
    )

    if report.compiled and payload.version_id:
        existing = get_version_or_project_latest(payload.version_id)
        if existing:
            jd_analysis = JDAnalysisResult(**json.loads(existing["jd_analysis_json"]))
            parsed_after = parse_resume(payload.latex_source, source_type="tex")
            ats_after = evaluate_ats_alignment(
                jd_analysis=jd_analysis,
                parsed_resume=parsed_after,
                latex_source=payload.latex_source,
                extracted_pdf_text=extracted_text,
            )
            update_version_compiled_artifacts(
                version_id=payload.version_id,
                optimized_latex=payload.latex_source,
                pdf_path=str(pdf_path),
                latex_path=str(tex_path),
                compiler_used=report.compiler_used,
                ats_after=ats_after.model_dump(),
            )

    return {
        "version_id": ver_id,
        "project_id": proj_id,
        "pdf_validation": report.model_dump(),
        "pdf_download_url": f"/api/resume/{ver_id}/download/pdf",
        "latex_download_url": f"/api/resume/{ver_id}/download/latex",
    }


@app.post("/api/resume/optimize", response_model=OptimizeResumeResponse)
def optimize_resume_endpoint(payload: OptimizeResumeRequest) -> OptimizeResumeResponse:
    if not payload.jd_text.strip():
        raise HTTPException(status_code=400, detail="Job description cannot be empty.")
    if not payload.latex_source.strip():
        raise HTTPException(status_code=400, detail="Resume source cannot be empty.")

    jd_analysis = payload.jd_analysis or analyze_job_description(payload.jd_text, payload.provider)
    parsed_before = payload.parsed_resume or parse_resume(payload.latex_source, source_type="tex")
    gap_analysis = payload.gap_analysis or analyze_resume_gaps(jd_analysis, parsed_before)
    ats_before = evaluate_ats_alignment(
        jd_analysis=jd_analysis,
        parsed_resume=parsed_before,
        latex_source=payload.latex_source,
    )

    optimized_latex, improved_summary, bullet_diffs, reorganized_skills, mod_history = optimize_resume_pipeline(
        original_latex=payload.latex_source,
        jd_text=payload.jd_text,
        jd_analysis=jd_analysis,
        parsed_resume=parsed_before,
        gap_analysis=gap_analysis,
        provider_override=payload.provider,
    )

    project_id = payload.project_id or str(uuid.uuid4())
    version_id = str(uuid.uuid4())
    out_dir = settings.storage_path / project_id / version_id
    out_dir.mkdir(parents=True, exist_ok=True)

    tex_path = out_dir / "resume_optimized.tex"
    pdf_path = out_dir / "resume_optimized.pdf"
    tex_path.write_text(optimized_latex, encoding="utf-8")

    pdf_validation, extracted_pdf_text = compile_and_validate_pdf(
        optimized_latex,
        pdf_path,
        expected_keywords=jd_analysis.technical_skills,
    )

    parsed_after = parse_resume(optimized_latex, source_type="tex")
    ats_after = evaluate_ats_alignment(
        jd_analysis=jd_analysis,
        parsed_resume=parsed_after,
        latex_source=optimized_latex,
        extracted_pdf_text=extracted_pdf_text if pdf_validation.compiled else None,
    )

    version_num = save_project_and_version(
        project_id=project_id,
        version_id=version_id,
        job_title=jd_analysis.job_title,
        company_name=jd_analysis.company_name,
        jd_text=payload.jd_text,
        original_latex=payload.latex_source,
        optimized_latex=optimized_latex,
        pdf_path=str(pdf_path),
        latex_path=str(tex_path),
        jd_analysis=jd_analysis.model_dump(),
        ats_before=ats_before.model_dump(),
        ats_after=ats_after.model_dump(),
        gap_analysis=gap_analysis.model_dump(),
        modification_history=mod_history,
        compiler_used=pdf_validation.compiler_used,
    )

    return OptimizeResumeResponse(
        project_id=project_id,
        version_id=version_id,
        version_number=version_num,
        jd_analysis=jd_analysis,
        parsed_resume_before=parsed_before,
        parsed_resume_after=parsed_after,
        gap_analysis=gap_analysis,
        ats_before=ats_before,
        ats_after=ats_after,
        optimized_latex=optimized_latex,
        original_latex=payload.latex_source,
        improved_summary=improved_summary,
        bullet_diffs=bullet_diffs,
        reorganized_skills=reorganized_skills,
        modification_history=mod_history,
        pdf_validation=pdf_validation,
        pdf_download_url=f"/api/resume/{version_id}/download/pdf",
        latex_download_url=f"/api/resume/{version_id}/download/latex",
        created_at=get_version_or_project_latest(version_id)["created_at"],
    )


@app.get("/api/resume/{identifier}")
def get_resume_details(identifier: str) -> Dict[str, Any]:
    row = get_version_or_project_latest(identifier)
    if not row:
        raise HTTPException(status_code=404, detail="Resume version or project not found.")
    return {
        "version_id": row["id"],
        "project_id": row["project_id"],
        "version_number": row["version_number"],
        "job_title": row["job_title"],
        "company_name": row["company_name"],
        "jd_text": row["jd_text"],
        "original_latex": row["original_latex"],
        "optimized_latex": row["optimized_latex"],
        "jd_analysis": json.loads(row["jd_analysis_json"]),
        "ats_before": json.loads(row["ats_before_json"]),
        "ats_after": json.loads(row["ats_after_json"]),
        "gap_analysis": json.loads(row["gap_analysis_json"]),
        "modification_history": json.loads(row["modification_history_json"]),
        "compiler_used": row["compiler_used"],
        "created_at": row["created_at"],
        "pdf_download_url": f"/api/resume/{row['id']}/download/pdf",
        "latex_download_url": f"/api/resume/{row['id']}/download/latex",
    }


@app.get("/api/resume/{project_id}/versions", response_model=List[ResumeVersionSummary])
def list_resume_versions(project_id: str) -> List[ResumeVersionSummary]:
    rows = get_project_versions(project_id)
    if not rows:
        raise HTTPException(status_code=404, detail="No versions found for this project.")
    out: List[ResumeVersionSummary] = []
    for r in rows:
        ats_after = json.loads(r["ats_after_json"])
        out.append(
            ResumeVersionSummary(
                version_id=r["id"],
                project_id=r["project_id"],
                version_number=r["version_number"],
                job_title=r["job_title"],
                company_name=r["company_name"],
                jd_alignment_score=float(ats_after.get("jd_alignment_score", 0.0)),
                ats_compatibility_score=float(ats_after.get("ats_compatibility_score", 0.0)),
                compiler_used=r["compiler_used"],
                created_at=r["created_at"],
                modification_history=json.loads(r["modification_history_json"]),
            )
        )
    return out


@app.get("/api/resume/{identifier}/download/pdf")
def download_resume_pdf(identifier: str) -> FileResponse:
    row = get_version_or_project_latest(identifier)
    if not row or not row.get("pdf_path"):
        raise HTTPException(status_code=404, detail="Compiled PDF not found.")
    pdf_file = Path(row["pdf_path"])
    if not pdf_file.exists():
        raise HTTPException(status_code=404, detail="PDF file missing on disk.")
    return FileResponse(
        path=str(pdf_file),
        media_type="application/pdf",
        filename=f"ResumeForge_v{row['version_number']}.pdf",
    )


@app.get("/api/resume/{identifier}/download/latex")
def download_resume_latex(identifier: str) -> FileResponse:
    row = get_version_or_project_latest(identifier)
    if not row or not row.get("latex_path"):
        raise HTTPException(status_code=404, detail="LaTeX source not found.")
    tex_file = Path(row["latex_path"])
    if not tex_file.exists():
        raise HTTPException(status_code=404, detail="LaTeX file missing on disk.")
    return FileResponse(
        path=str(tex_file),
        media_type="application/x-tex",
        filename=f"ResumeForge_v{row['version_number']}.tex",
    )
