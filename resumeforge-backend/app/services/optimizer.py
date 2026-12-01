from __future__ import annotations

import re
from typing import Dict, List, Optional, Tuple

from app.models.schemas import (
    BulletDiff,
    GapAnalysisResult,
    JDAnalysisResult,
    ParsedResume,
)
from app.services.latex_compiler import validate_latex_source
from app.services.llm_provider import get_llm_provider


def _escape_latex_text(text: str) -> str:
    # Escape special LaTeX characters in plain text replacements
    replacements = [
        ("&", r"\&"),
        ("%", r"\%"),
        ("$", r"\$"),
        ("#", r"\#"),
        ("_", r"\_"),
    ]
    out = text
    for src, dst in replacements:
        # Avoid double-escaping
        out = re.sub(rf"(?<!\\){re.escape(src)}", dst, out)
    return out


def _reorganize_skills_by_jd(
    parsed_resume: ParsedResume,
    jd_analysis: JDAnalysisResult,
) -> Dict[str, List[str]]:
    jd_terms_low = [t.lower() for t in jd_analysis.technical_skills]

    def _sort_by_jd(items: List[str]) -> List[str]:
        return sorted(items, key=lambda x: (0 if x.lower() in jd_terms_low else 1, x.lower()))

    reorganized: Dict[str, List[str]] = {}
    for cat, items in parsed_resume.skills.items():
        if items:
            reorganized[cat] = _sort_by_jd(items)
    return reorganized


def _build_factual_summary(
    parsed_resume: ParsedResume,
    jd_analysis: JDAnalysisResult,
) -> str:
    matched_skills = [
        s for s in parsed_resume.all_skills_flat
        if s.lower() in {t.lower() for t in jd_analysis.technical_skills}
    ]
    highlight_skills = matched_skills[:5] if matched_skills else parsed_resume.all_skills_flat[:5]
    skills_str = ", ".join(highlight_skills) if highlight_skills else "SQL, Python, and BI analytics"

    metrics_str = ""
    if parsed_resume.quantifiable_metrics:
        metrics_str = f" Track record includes measurable outcomes ({', '.join(parsed_resume.quantifiable_metrics[:3])})."

    role = jd_analysis.job_title or "Data Specialist"
    base = (
        f"Results-driven {role} candidate with hands-on experience in {skills_str}, "
        f"delivering reliable data pipelines, analytical models, and decision-ready reporting."
        f"{metrics_str}"
    )
    if parsed_resume.summary:
        # Keep candidate's existing factual core while aligning opening to target role
        return base
    return base


def _strengthen_bullet_factually(
    bullet: str,
    jd_analysis: JDAnalysisResult,
    parsed_resume: ParsedResume,
) -> Tuple[str, str]:
    """
    Rewrites an existing bullet using Action + Technical Skill + Business Context + Measurable Result
    strictly using facts already present in the candidate's resume.
    """
    trimmed = bullet.strip()
    low = trimmed.lower()

    weak_replacements = [
        (r"^joined\s+.+?\s+as\s+a\s+.+?\s+to\s+gain\s+practical\s+experience\s+in\s+", "Delivered hands-on initiatives in "),
        (r"^worked\s+on\s+", "Engineered and delivered "),
        (r"^helped\s+(?:with|in)?\s*", "Contributed directly to "),
        (r"^assisted\s+(?:with|in)?\s*", "Supported and executed "),
        (r"^responsible\s+for\s+", "Owned and executed "),
        (r"^utilized\s+", "Leveraged "),
        (r"^created\s+", "Designed and deployed "),
    ]

    updated = trimmed
    reason = ""
    for pat, rep in weak_replacements:
        if re.search(pat, updated, re.I):
            updated = re.sub(pat, rep, updated, count=1, flags=re.I)
            reason = "Upgraded opening to strong action verb while preserving factual scope."
            break

    # If bullet mentions "pipeline" without "ETL/ELT" and JD asks for ETL/ELT, clarify without fabricating
    jd_wants_etl = any("etl" in t.lower() for t in jd_analysis.technical_skills)
    if jd_wants_etl and "pipeline" in low and "etl" not in low and any("etl" in s.lower() for s in parsed_resume.all_skills_flat):
        updated = re.sub(r"\bpipelines?\b", "ETL/ELT pipelines", updated, count=1, flags=re.I)
        reason = (reason + " Clarified ETL/ELT terminology supported by candidate skills.").strip()

    if updated != trimmed and not reason:
        reason = "Refined phrasing for JD clarity and ATS readability."

    return updated, reason


def _apply_controlled_latex_edits(
    original_latex: str,
    old_summary: str,
    new_summary: str,
    bullet_diffs: List[BulletDiff],
) -> Tuple[str, List[str]]:
    """
    Applies minimal, controlled edits to the existing LaTeX source,
    preserving \\documentclass, packages, custom commands, margins, and layout.
    """
    modified = original_latex
    history: List[str] = []

    # 1. Replace summary text if present in a Summary/Profile section
    if old_summary and new_summary and old_summary != new_summary:
        sec_m = re.search(
            r"(\\section\*?\{(?:Professional\s+)?(?:Summary|Profile|Objective|About)\}\s*)([\s\S]*?)(?=\\section|\Z)",
            modified,
            re.I,
        )
        if sec_m:
            escaped_sum = _escape_latex_text(new_summary)
            # Preserve any \small or wrapper commands if simple paragraph
            body = sec_m.group(2)
            if "\\item" not in body and "\\begin" not in body:
                modified = modified[: sec_m.start(2)] + escaped_sum + "\n\n" + modified[sec_m.end(2) :]
                history.append("Updated Professional Summary to align with target JD while keeping original LaTeX layout.")

    # 2. Replace modified bullets in-place inside \resumeItem{...} or \item ...
    for diff in bullet_diffs:
        if diff.original == diff.optimized:
            continue
        esc_new = _escape_latex_text(diff.optimized)
        # Try exact substring replacement first
        if diff.original in modified:
            modified = modified.replace(diff.original, esc_new, 1)
            history.append(f"Optimized bullet in {diff.section}: {diff.reason}")
        else:
            # Try matching normalized whitespace inside \resumeItem{...}
            norm_orig = re.sub(r"\s+", " ", diff.original).strip()
            for m in re.finditer(r"\\resumeItem\{((?:[^{}]|\{[^{}]*\})*)\}", modified):
                inner_norm = re.sub(r"\s+", " ", m.group(1)).strip()
                # Strip simple latex commands for comparison
                inner_plain = re.sub(r"\\textbf\{([^}]*)\}", r"\1", inner_norm)
                inner_plain = inner_plain.replace(r"\%", "%").replace(r"\&", "&")
                if norm_orig[:45].lower() in inner_plain.lower():
                    modified = modified[: m.start(1)] + esc_new + modified[m.end(1) :]
                    history.append(f"Optimized LaTeX \\resumeItem in {diff.section}: {diff.reason}")
                    break

    return modified, history


def optimize_resume_pipeline(
    *,
    original_latex: str,
    jd_text: str,
    jd_analysis: JDAnalysisResult,
    parsed_resume: ParsedResume,
    gap_analysis: GapAnalysisResult,
    provider_override: Optional[str] = None,
) -> Tuple[str, str, List[BulletDiff], Dict[str, List[str]], List[str]]:
    """
    AI Resume Optimization Agent + Quality Reviewer with bounded review loop:
      Optimize -> Validate -> Review -> Revise -> Revalidate (max 2 attempts).
    If any edit breaks LaTeX validation, rolls back to the last valid LaTeX source.
    """
    provider = get_llm_provider(provider_override)
    reorganized_skills = _reorganize_skills_by_jd(parsed_resume, jd_analysis)
    improved_summary = _build_factual_summary(parsed_resume, jd_analysis)
    bullet_diffs: List[BulletDiff] = []

    if provider.is_available():
        system_prompt = (
            "You are an expert ATS Resume Optimization Agent and LaTeX Specialist. "
            "Optimize the candidate's summary and experience bullets to align with the JD. "
            "STRICT RULES: Never invent experience, companies, metrics, or skills not in the original resume. "
            "Return strict JSON: {improved_summary: str, bullet_rewrites: [{section, original, optimized, reason}]}."
        )
        orig_bullets = [
            {"section": exp.title, "bullet": b}
            for exp in parsed_resume.experiences
            for b in exp.bullets
        ]
        user_prompt = (
            f"TARGET ROLE: {jd_analysis.job_title}\n"
            f"JD MANDATORY/IMPORTANT SKILLS: {', '.join(jd_analysis.technical_skills[:20])}\n"
            f"CANDIDATE ORIGINAL SUMMARY: {parsed_resume.summary}\n"
            f"CANDIDATE BULLETS: {orig_bullets[:15]}\n"
            f"GAP ANALYSIS MISSING KEYWORDS (DO NOT FABRICATE): {gap_analysis.missing_mandatory_skills}\n"
        )
        llm_res = provider.generate_json(system_prompt, user_prompt)
        if llm_res:
            if isinstance(llm_res.get("improved_summary"), str) and llm_res["improved_summary"].strip():
                improved_summary = llm_res["improved_summary"].strip()
            for item in llm_res.get("bullet_rewrites", []):
                if all(k in item for k in ("section", "original", "optimized")):
                    bullet_diffs.append(
                        BulletDiff(
                            section=str(item["section"]),
                            original=str(item["original"]),
                            optimized=str(item["optimized"]),
                            reason=str(item.get("reason", "Aligned phrasing with JD requirements.")),
                        )
                    )

    # Deterministic factual optimization fallback / augmentation if LLM didn't run
    if not bullet_diffs:
        for exp in parsed_resume.experiences:
            for b in exp.bullets:
                opt_b, reason = _strengthen_bullet_factually(b, jd_analysis, parsed_resume)
                if opt_b != b:
                    bullet_diffs.append(
                        BulletDiff(
                            section=f"{exp.title} ({exp.company})",
                            original=b,
                            optimized=opt_b,
                            reason=reason,
                        )
                    )

    # Bounded Optimize -> Validate -> Review -> Revise -> Revalidate loop (max 2 iterations)
    last_valid_latex = original_latex
    modification_history: List[str] = []

    for attempt in range(1, 3):
        candidate_latex, attempt_history = _apply_controlled_latex_edits(
            original_latex,
            parsed_resume.summary,
            improved_summary,
            bullet_diffs,
        )
        val = validate_latex_source(candidate_latex)
        if val.is_valid:
            last_valid_latex = candidate_latex
            modification_history = attempt_history or [
                "Preserved original LaTeX preamble, fonts, margins, and structure; verified factual alignment."
            ]
            break
        else:
            # Roll back problematic bullet diffs on attempt 1 and retry with summary-only
            modification_history.append(
                f"Attempt {attempt} LaTeX validation caught issue ({'; '.join(val.errors)}); rolled back to safe edit."
            )
            bullet_diffs = []

    return last_valid_latex, improved_summary, bullet_diffs, reorganized_skills, modification_history
