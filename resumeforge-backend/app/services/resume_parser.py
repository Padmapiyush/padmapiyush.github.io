from __future__ import annotations

import io
import re
from typing import Dict, List, Tuple

from pylatexenc.latex2text import LatexNodes2Text
from pypdf import PdfReader

from app.models.schemas import (
    EducationEntry,
    ExperienceEntry,
    LatexMetadata,
    ParsedResume,
    ProjectEntry,
)
from app.services.jd_analyzer import (
    CLOUD_PLATFORMS,
    FRAMEWORKS_AND_LIBS,
    PROGRAMMING_LANGUAGES,
    TOOLS_AND_TECH,
    _extract_matching_terms,
)

_L2T = LatexNodes2Text()


def _latex_to_plain(snippet: str) -> str:
    try:
        cleaned = _L2T.latex_to_text(snippet)
        return re.sub(r"\s+", " ", cleaned).strip()
    except Exception:
        cleaned = re.sub(r"\\[a-zA-Z]+\*?\{([^}]*)\}", r"\1", snippet)
        cleaned = re.sub(r"[{}]", "", cleaned)
        return re.sub(r"\s+", " ", cleaned).strip()


def extract_text_from_pdf_bytes(pdf_bytes: bytes) -> str:
    reader = PdfReader(io.BytesIO(pdf_bytes))
    pages_text = []
    for page in reader.pages:
        pages_text.append(page.extract_text() or "")
    return "\n".join(pages_text).strip()


def _extract_latex_metadata(latex_source: str) -> LatexMetadata:
    doc_class_m = re.search(r"\\documentclass(?:\[[^\]]*\])?\{([^}]+)\}", latex_source)
    packages = re.findall(r"\\usepackage(?:\[[^\]]*\])?\{([^}]+)\}", latex_source)
    custom_cmds = re.findall(r"\\(?:newcommand|renewcommand)\{\\([a-zA-Z0-9_]+)\}", latex_source)
    has_hyperlinks = bool(re.search(r"\\href\{|\\url\{", latex_source))
    has_two_cols = bool(
        re.search(r"twocolumn|\\begin\{multicols\}|\\begin\{minipage\}", latex_source)
    )

    section_matches = list(re.finditer(r"\\section\*?\{([^}]+)\}", latex_source))
    section_headings = [_latex_to_plain(m.group(1)) for m in section_matches]
    section_spans: Dict[str, str] = {}

    end_doc = latex_source.find(r"\end{document}")
    if end_doc == -1:
        end_doc = len(latex_source)

    for idx, m in enumerate(section_matches):
        heading = _latex_to_plain(m.group(1))
        start = m.start()
        end = section_matches[idx + 1].start() if idx + 1 < len(section_matches) else end_doc
        section_spans[heading] = latex_source[start:end]

    return LatexMetadata(
        is_latex=True,
        document_class=doc_class_m.group(1) if doc_class_m else None,
        packages=[p.strip() for pkg in packages for p in pkg.split(",") if p.strip()],
        custom_commands=custom_cmds,
        has_hyperlinks=has_hyperlinks,
        has_two_columns=has_two_cols,
        section_headings=section_headings,
        section_spans=section_spans,
    )


def _extract_personal_info(text: str) -> Dict[str, str]:
    info: Dict[str, str] = {}
    email_m = re.search(r"[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}", text)
    if email_m:
        info["email"] = email_m.group(0)
    phone_m = re.search(r"(?:\+?\d{1,3}[\s\-]?)?\(?\d{3,5}\)?[\s\-]?\d{3,5}[\s\-]?\d{4}", text)
    if phone_m:
        info["phone"] = phone_m.group(0).strip()
    linkedin_m = re.search(r"(?:https?://)?(?:www\.)?linkedin\.com/in/[a-zA-Z0-9\-_%]+", text, re.I)
    if linkedin_m:
        info["linkedin"] = linkedin_m.group(0)
    github_m = re.search(r"(?:https?://)?(?:www\.)?github\.com/[a-zA-Z0-9\-_]+", text, re.I)
    if github_m:
        info["github"] = github_m.group(0)

    # First non-empty line in plain text often has the name
    for ln in text.splitlines():
        s = ln.strip()
        if s and "@" not in s and len(s.split()) <= 5 and not s.lower().startswith(("http", "resume", "summary")):
            info["name"] = s
            break
    return info


def _find_section_by_keywords(section_spans: Dict[str, str], keywords: List[str]) -> Tuple[str, str]:
    for heading, span in section_spans.items():
        if any(k in heading.lower() for k in keywords):
            return heading, span
    return "", ""


def _parse_latex_bullets(span: str) -> List[str]:
    bullets: List[str] = []
    # Match \resumeItem{...} or \item ...
    for m in re.finditer(r"\\resumeItem\{((?:[^{}]|\{[^{}]*\})*)\}", span):
        txt = _latex_to_plain(m.group(1))
        if txt:
            bullets.append(txt)
    if not bullets:
        for m in re.finditer(r"\\item\s+([^\n\\]+(?:(?:\n(?!\s*\\(?:item|end|section|resume)).+))*)", span):
            txt = _latex_to_plain(m.group(1))
            if txt:
                bullets.append(txt)
    return bullets


def _parse_latex_experiences(exp_span: str) -> List[ExperienceEntry]:
    entries: List[ExperienceEntry] = []
    if not exp_span:
        return entries

    # Pattern 1: \resumeSubheading{Title}{Dates}{Company}{Location}
    sub_matches = list(
        re.finditer(
            r"\\resumeSubheading\s*\{([^}]*)\}\s*\{([^}]*)\}\s*\{([^}]*)\}\s*\{([^}]*)\}",
            exp_span,
        )
    )
    if sub_matches:
        for idx, m in enumerate(sub_matches):
            start = m.start()
            end = sub_matches[idx + 1].start() if idx + 1 < len(sub_matches) else len(exp_span)
            block = exp_span[start:end]
            entries.append(
                ExperienceEntry(
                    title=_latex_to_plain(m.group(1)),
                    dates=_latex_to_plain(m.group(2)),
                    company=_latex_to_plain(m.group(3)),
                    location=_latex_to_plain(m.group(4)),
                    bullets=_parse_latex_bullets(block),
                    raw_latex_span=block,
                )
            )
        return entries

    # Pattern 2: Generic \textbf{...} blocks with \item bullets
    bullets = _parse_latex_bullets(exp_span)
    header_m = re.search(r"\\textbf\{([^}]+)\}", exp_span)
    if bullets or header_m:
        entries.append(
            ExperienceEntry(
                title=_latex_to_plain(header_m.group(1)) if header_m else "Experience Role",
                company="Organization",
                bullets=bullets,
                raw_latex_span=exp_span,
            )
        )
    return entries


def _parse_latex_projects(proj_span: str) -> List[ProjectEntry]:
    projects: List[ProjectEntry] = []
    if not proj_span:
        return projects

    proj_matches = list(
        re.finditer(
            r"\\resumeProjectHeading\s*\{((?:[^{}]|\{[^{}]*\})*)\}\s*\{([^}]*)\}",
            proj_span,
        )
    )
    if proj_matches:
        for idx, m in enumerate(proj_matches):
            start = m.start()
            end = proj_matches[idx + 1].start() if idx + 1 < len(proj_matches) else len(proj_span)
            block = proj_span[start:end]
            heading_plain = _latex_to_plain(m.group(1))
            parts = [p.strip() for p in heading_plain.split("|", 1)]
            name = parts[0]
            tech_list = [t.strip() for t in parts[1].split(",")] if len(parts) > 1 else []
            projects.append(
                ProjectEntry(
                    name=name,
                    technologies=tech_list,
                    bullets=_parse_latex_bullets(block),
                    raw_latex_span=block,
                )
            )
        return projects

    bullets = _parse_latex_bullets(proj_span)
    if bullets:
        projects.append(
            ProjectEntry(
                name="Featured Project",
                bullets=bullets,
                raw_latex_span=proj_span,
            )
        )
    return projects


def _parse_latex_education(edu_span: str) -> List[EducationEntry]:
    entries: List[EducationEntry] = []
    if not edu_span:
        return entries
    for m in re.finditer(
        r"\\resumeSubheading\s*\{([^}]*)\}\s*\{([^}]*)\}\s*\{([^}]*)\}\s*\{([^}]*)\}",
        edu_span,
    ):
        entries.append(
            EducationEntry(
                institution=_latex_to_plain(m.group(1)),
                dates=_latex_to_plain(m.group(2)),
                degree=_latex_to_plain(m.group(3)),
                details=_latex_to_plain(m.group(4)),
            )
        )
    if not entries:
        plain = _latex_to_plain(edu_span)
        if plain:
            entries.append(EducationEntry(degree=plain[:120], institution="Academic Institution"))
    return entries


def parse_resume(source_text: str, source_type: str = "tex") -> ParsedResume:
    """Resume Parsing Agent supporting .tex, .pdf (extracted text), and .txt."""
    is_latex = source_type == "tex" or ("\\documentclass" in source_text and "\\begin{document}" in source_text)

    if is_latex:
        meta = _extract_latex_metadata(source_text)
        plain_full = _latex_to_plain(source_text)
        personal_info = _extract_personal_info(plain_full)

        # Extract header name from \Huge or \textbf in preamble/top
        name_m = re.search(r"\\(?:Huge|LARGE|Large)\s*(?:\\scshape|\\bfseries)?\s*([^}\\\n]+)", source_text)
        if name_m:
            personal_info["name"] = _latex_to_plain(name_m.group(1))

        _, sum_span = _find_section_by_keywords(meta.section_spans, ["summary", "profile", "objective", "about"])
        summary_text = ""
        if sum_span:
            # Strip the \section{...} line itself
            sum_body = re.sub(r"\\section\*?\{[^}]+\}", "", sum_span, count=1)
            summary_text = _latex_to_plain(sum_body)

        _, exp_span = _find_section_by_keywords(meta.section_spans, ["experience", "employment", "work"])
        experiences = _parse_latex_experiences(exp_span)

        _, proj_span = _find_section_by_keywords(meta.section_spans, ["project"])
        projects = _parse_latex_projects(proj_span)

        _, edu_span = _find_section_by_keywords(meta.section_spans, ["education", "academic"])
        education = _parse_latex_education(edu_span)

        _, cert_span = _find_section_by_keywords(meta.section_spans, ["certif", "award", "honor"])
        certifications: List[str] = []
        if cert_span:
            certifications = _parse_latex_bullets(cert_span)
            if not certifications:
                cert_body = re.sub(r"\\section\*?\{[^}]+\}", "", cert_span, count=1)
                certifications = [c.strip() for c in _latex_to_plain(cert_body).split(",") if c.strip()]
    else:
        meta = LatexMetadata(is_latex=False)
        plain_full = source_text
        personal_info = _extract_personal_info(plain_full)
        summary_text = ""
        experiences = []
        projects = []
        education = []
        certifications = []

        # Simple plain-text heuristic parser
        lines = [ln.strip() for ln in plain_full.splitlines() if ln.strip()]
        bullets = [ln.lstrip("•-* ") for ln in lines if ln.startswith(("•", "-", "*"))]
        if bullets:
            experiences.append(
                ExperienceEntry(title="Experience", company="Parsed Resume", bullets=bullets)
            )
        for ln in lines:
            if any(k in ln.lower() for k in ["b.tech", "m.tech", "mca", "bca", "bachelor", "master", "university", "college"]):
                education.append(EducationEntry(degree=ln, institution=ln))
                break

    langs = _extract_matching_terms(plain_full, PROGRAMMING_LANGUAGES)
    frameworks = _extract_matching_terms(plain_full, FRAMEWORKS_AND_LIBS)
    clouds = _extract_matching_terms(plain_full, CLOUD_PLATFORMS)
    tools = _extract_matching_terms(plain_full, TOOLS_AND_TECH)

    skills_grouped: Dict[str, List[str]] = {}
    if langs:
        skills_grouped["Programming Languages"] = langs
    if clouds:
        skills_grouped["Cloud Platforms"] = clouds
    if frameworks:
        skills_grouped["Frameworks & Libraries"] = frameworks
    if tools:
        skills_grouped["BI, Databases & Tools"] = tools

    all_skills_flat: List[str] = []
    for s_list in skills_grouped.values():
        for s in s_list:
            if s not in all_skills_flat:
                all_skills_flat.append(s)

    metrics = re.findall(r"\b\d+(?:\.\d+)?(?:\+|%|x|M\+|K\+)?\b", plain_full)
    # Keep meaningful metrics (%, +, M+, or 2+ digits)
    quantifiable_metrics = [
        m for m in metrics if ("%" in m or "+" in m or "M" in m or "x" in m)
    ][:15]

    return ParsedResume(
        raw_source=source_text,
        source_type=source_type,
        personal_info=personal_info,
        summary=summary_text,
        experiences=experiences,
        skills=skills_grouped,
        all_skills_flat=all_skills_flat,
        projects=projects,
        certifications=certifications,
        education=education,
        achievements=[
            b for exp in experiences for b in exp.bullets
            if any(ch in b for ch in ["%", "+"])
        ][:10],
        quantifiable_metrics=quantifiable_metrics,
        latex_metadata=meta,
    )
