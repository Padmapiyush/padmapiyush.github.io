from __future__ import annotations

import re
import shutil
import subprocess
import tempfile
from pathlib import Path
from typing import List, Tuple

from pypdf import PdfReader
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import LETTER
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import HRFlowable, Paragraph, SimpleDocTemplate, Spacer

from app.core.config import settings
from app.models.schemas import LatexValidationResult, PDFValidationReport
from app.services.resume_parser import parse_resume

DANGEROUS_LATEX_PATTERNS = [
    (r"\\write18", "Shell escape (\\write18) is forbidden for security."),
    (r"\\immediate\\write18", "Shell escape (\\immediate\\write18) is forbidden."),
    (r"\\input\s*\{/(?:etc|usr|var|root|proc)", "Absolute system path \\input is forbidden."),
    (r"\\openout", "Arbitrary file output (\\openout) is forbidden."),
    (r"\\catcode", "Low-level \\catcode manipulation is blocked."),
]


def detect_available_latex_compiler() -> str:
    for binary in ("xelatex", "lualatex", "pdflatex"):
        if shutil.which(binary):
            return binary
    return "reportlab-fallback"


def validate_latex_source(latex_source: str) -> LatexValidationResult:
    errors: List[str] = []
    warnings: List[str] = []
    security_issues: List[str] = []

    if not latex_source or len(latex_source.strip()) < 30:
        errors.append("LaTeX source is empty or too short.")
        return LatexValidationResult(is_valid=False, errors=errors)

    for pattern, msg in DANGEROUS_LATEX_PATTERNS:
        if re.search(pattern, latex_source, re.I):
            security_issues.append(msg)
            errors.append(msg)

    if "\\documentclass" not in latex_source:
        errors.append("Missing \\documentclass declaration.")
    if "\\begin{document}" not in latex_source or "\\end{document}" not in latex_source:
        errors.append("Missing \\begin{document} or \\end{document} environment.")

    # Check balanced braces (ignoring escaped \{ and \} and non-escaped % comments)
    stripped = re.sub(r"\\[{}]", "", latex_source)
    stripped = re.sub(r"(?<!\\)%.*", "", stripped)
    depth = 0
    for ch in stripped:
        if ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth < 0:
                errors.append("Unmatched closing brace '}' detected in LaTeX source.")
                break
    if depth > 0:
        errors.append(f"Unclosed opening brace '{{' detected ({depth} unclosed).")

    # Check matching \begin{env} and \end{env}
    begins = re.findall(r"\\begin\{([a-zA-Z0-9*]+)\}", stripped)
    ends = re.findall(r"\\end\{([a-zA-Z0-9*]+)\}", stripped)
    if len(begins) != len(ends):
        warnings.append(
            f"Environment count mismatch: {len(begins)} \\begin blocks vs {len(ends)} \\end blocks."
        )

    return LatexValidationResult(
        is_valid=len(errors) == 0,
        errors=errors,
        warnings=warnings,
        security_issues=security_issues,
    )


def _render_fallback_pdf(latex_source: str, out_pdf: Path) -> None:
    """
    Clean pure-Python ATS-readable PDF renderer used when XeLaTeX/LuaLaTeX
    is not installed on the local host (Docker image includes full TeX Live + XeLaTeX).
    """
    parsed = parse_resume(latex_source, source_type="tex")

    doc = SimpleDocTemplate(
        str(out_pdf),
        pagesize=LETTER,
        leftMargin=0.55 * inch,
        rightMargin=0.55 * inch,
        topMargin=0.5 * inch,
        bottomMargin=0.5 * inch,
    )

    styles = getSampleStyleSheet()
    name_style = ParagraphStyle(
        "ResumeName",
        parent=styles["Heading1"],
        fontName="Helvetica-Bold",
        fontSize=18,
        leading=22,
        spaceAfter=2,
        alignment=TA_LEFT,
    )
    contact_style = ParagraphStyle(
        "ResumeContact",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9,
        leading=12,
        spaceAfter=8,
    )
    sec_style = ParagraphStyle(
        "ResumeSection",
        parent=styles["Heading2"],
        fontName="Helvetica-Bold",
        fontSize=11,
        leading=14,
        spaceBefore=8,
        spaceAfter=3,
    )
    role_style = ParagraphStyle(
        "ResumeRole",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=9.5,
        leading=12,
        spaceBefore=4,
        spaceAfter=1,
    )
    body_style = ParagraphStyle(
        "ResumeBody",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9,
        leading=12,
        spaceAfter=2,
    )
    bullet_style = ParagraphStyle(
        "ResumeBullet",
        parent=body_style,
        leftIndent=12,
        firstLineIndent=-8,
        spaceAfter=2,
    )

    def _esc(txt: str) -> str:
        return txt.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")

    story = []
    name = parsed.personal_info.get("name", "Candidate Resume")
    story.append(Paragraph(_esc(name), name_style))

    contact_parts = [
        v for k, v in parsed.personal_info.items()
        if k in ("email", "phone", "linkedin", "github") and v
    ]
    if contact_parts:
        story.append(Paragraph(_esc(" | ".join(contact_parts)), contact_style))

    if parsed.summary:
        story.append(Paragraph("PROFESSIONAL SUMMARY", sec_style))
        story.append(HRFlowable(width="100%", thickness=0.6))
        story.append(Spacer(1, 3))
        story.append(Paragraph(_esc(parsed.summary), body_style))

    if parsed.experiences:
        story.append(Paragraph("EXPERIENCE", sec_style))
        story.append(HRFlowable(width="100%", thickness=0.6))
        for exp in parsed.experiences:
            header = f"{exp.title} — {exp.company}"
            if exp.dates:
                header += f" ({exp.dates})"
            story.append(Paragraph(_esc(header), role_style))
            for b in exp.bullets:
                story.append(Paragraph(f"• {_esc(b)}", bullet_style))

    if parsed.projects:
        story.append(Paragraph("PROJECTS", sec_style))
        story.append(HRFlowable(width="100%", thickness=0.6))
        for proj in parsed.projects:
            p_head = proj.name
            if proj.technologies:
                p_head += f" | {', '.join(proj.technologies)}"
            story.append(Paragraph(_esc(p_head), role_style))
            for b in proj.bullets:
                story.append(Paragraph(f"• {_esc(b)}", bullet_style))

    if parsed.skills:
        story.append(Paragraph("TECHNICAL SKILLS", sec_style))
        story.append(HRFlowable(width="100%", thickness=0.6))
        story.append(Spacer(1, 2))
        for cat, items in parsed.skills.items():
            story.append(Paragraph(f"<b>{_esc(cat)}:</b> {_esc(', '.join(items))}", body_style))

    if parsed.education:
        story.append(Paragraph("EDUCATION", sec_style))
        story.append(HRFlowable(width="100%", thickness=0.6))
        for edu in parsed.education:
            line = f"<b>{_esc(edu.institution)}</b> — {_esc(edu.degree)}"
            if edu.dates:
                line += f" ({_esc(edu.dates)})"
            story.append(Paragraph(line, body_style))

    if parsed.certifications:
        story.append(Paragraph("CERTIFICATIONS & HONORS", sec_style))
        story.append(HRFlowable(width="100%", thickness=0.6))
        for cert in parsed.certifications:
            story.append(Paragraph(f"• {_esc(cert)}", bullet_style))

    doc.build(story)


def compile_and_validate_pdf(
    latex_source: str,
    output_pdf_path: Path,
    expected_keywords: List[str] | None = None,
) -> Tuple[PDFValidationReport, str]:
    """
    Compiles LaTeX to PDF using XeLaTeX/LuaLaTeX/pdflatex (-no-shell-escape) if available,
    or falls back to ReportLab PDF rendering when TeX Live is not installed locally.
    Extracts text from generated PDF and validates content integrity.
    """
    validation = validate_latex_source(latex_source)
    if not validation.is_valid:
        return (
            PDFValidationReport(
                compiled=False,
                compiler_used="none",
                error_message="; ".join(validation.errors),
                compiler_logs="\n".join(validation.errors),
            ),
            "",
        )

    output_pdf_path.parent.mkdir(parents=True, exist_ok=True)
    compiler = detect_available_latex_compiler()
    logs = ""

    if compiler in ("xelatex", "lualatex", "pdflatex"):
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp = Path(tmpdir)
            tex_file = tmp / "resume.tex"
            tex_file.write_text(latex_source, encoding="utf-8")

            cmd = [
                compiler,
                "-interaction=nonstopmode",
                "-halt-on-error",
                "-no-shell-escape",
                "-output-directory",
                str(tmp),
                str(tex_file),
            ]
            try:
                proc = subprocess.run(
                    cmd,
                    capture_output=True,
                    text=True,
                    timeout=settings.latex_timeout_seconds,
                    check=False,
                )
                logs = (proc.stdout or "") + "\n" + (proc.stderr or "")
                compiled_pdf = tmp / "resume.pdf"
                if proc.returncode != 0 or not compiled_pdf.exists():
                    return (
                        PDFValidationReport(
                            compiled=False,
                            compiler_used=compiler,
                            compiler_logs=logs[-4000:],
                            error_message="LaTeX compilation failed. Check compiler logs.",
                        ),
                        "",
                    )
                shutil.copy2(compiled_pdf, output_pdf_path)
            except subprocess.TimeoutExpired:
                return (
                    PDFValidationReport(
                        compiled=False,
                        compiler_used=compiler,
                        error_message=f"Compilation timed out after {settings.latex_timeout_seconds}s.",
                    ),
                    "",
                )
    else:
        _render_fallback_pdf(latex_source, output_pdf_path)
        logs = (
            "Local XeLaTeX/LuaLaTeX binary not found on host; rendered ATS-compatible PDF using "
            "ReportLab fallback. Use Docker Compose for full TeX Live XeLaTeX compilation."
        )

    # Step 7–11: Extract text from generated PDF and validate integrity
    reader = PdfReader(str(output_pdf_path))
    page_count = len(reader.pages)
    extracted_text = "\n".join((p.extract_text() or "") for p in reader.pages).strip()

    missing_terms: List[str] = []
    if expected_keywords:
        ext_low = extracted_text.lower()
        for kw in expected_keywords[:12]:
            if kw.lower() not in ext_low:
                missing_terms.append(kw)

    ats_warnings: List[str] = []
    if page_count > 2:
        ats_warnings.append(f"Resume spans {page_count} pages; consider condensing to 1–2 pages.")
    if len(extracted_text) < 150:
        ats_warnings.append("Extracted PDF text is unexpectedly short.")

    integrity_ok = len(extracted_text) >= 150 and page_count >= 1

    report = PDFValidationReport(
        compiled=True,
        compiler_used=compiler,
        page_count=page_count,
        extracted_char_count=len(extracted_text),
        text_integrity_passed=integrity_ok,
        missing_expected_terms=missing_terms,
        ats_parsing_warnings=ats_warnings,
        compiler_logs=logs[-4000:],
    )
    return report, extracted_text
