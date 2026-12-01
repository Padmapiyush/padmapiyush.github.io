from __future__ import annotations

import re
from typing import List

from app.models.schemas import (
    GapAnalysisResult,
    GapItem,
    JDAnalysisResult,
    MatchStatus,
    ParsedResume,
    RequirementTier,
)


def _find_evidence_in_resume(term: str, parsed_resume: ParsedResume) -> tuple[str, MatchStatus]:
    term_low = term.lower()
    skills_low = [s.lower() for s in parsed_resume.all_skills_flat]

    exp_bullets = [b for exp in parsed_resume.experiences for b in exp.bullets]
    proj_bullets = [b for p in parsed_resume.projects for b in p.bullets]
    all_bullets = exp_bullets + proj_bullets

    matching_bullets = [
        b for b in all_bullets
        if re.search(rf"(?<![a-z0-9]){re.escape(term_low)}(?![a-z0-9])", b.lower())
    ]

    if matching_bullets:
        snippet = matching_bullets[0][:140] + ("..." if len(matching_bullets[0]) > 140 else "")
        return f"Demonstrated in experience/projects: \"{snippet}\"", MatchStatus.STRONG_MATCH

    if term_low in skills_low:
        return f"Listed in Skills section ({term}), but lacks detailed bullet evidence.", MatchStatus.PARTIAL_MATCH

    if term_low in parsed_resume.summary.lower():
        return f"Mentioned in Summary, needs stronger contextual bullet.", MatchStatus.PARTIAL_MATCH

    # Check related/synonym evidence (e.g., Airflow <-> pipeline orchestration, AWS Glue <-> ETL)
    if term_low in ("etl", "elt", "etl/elt") and any("pipeline" in b.lower() for b in all_bullets):
        return "Pipeline engineering experience present; explicit ETL/ELT phrasing can be clarified.", MatchStatus.PARTIAL_MATCH

    return "No evidence found in candidate resume.", MatchStatus.MISSING


def analyze_resume_gaps(
    jd_analysis: JDAnalysisResult,
    parsed_resume: ParsedResume,
) -> GapAnalysisResult:
    """Requirement Matching Agent comparing JD requirements against actual candidate resume."""
    items: List[GapItem] = []
    missing_mandatory: List[str] = []
    missing_tech: List[str] = []
    weak_descriptions: List[str] = []
    missing_quantified: List[str] = []
    positioning: List[str] = []

    seen_reqs = set()
    for req in jd_analysis.categorized_requirements:
        if req.requirement.lower() in seen_reqs:
            continue
        seen_reqs.add(req.requirement.lower())

        evidence, status = _find_evidence_in_resume(req.requirement, parsed_resume)

        if status == MatchStatus.STRONG_MATCH:
            gap_type = "matched"
            recommendation = "Retain and ensure prominent placement near top of section."
        elif status == MatchStatus.PARTIAL_MATCH:
            gap_type = "keyword_phrasing_gap"
            recommendation = (
                f"Clarify actual usage of {req.requirement} inside relevant experience/project bullets without inventing new claims."
            )
            positioning.append(
                f"Surface existing {req.requirement} experience in experience bullets rather than only in the skills list."
            )
        else:
            gap_type = "missing_experience"
            recommendation = "Do not fabricate. Only add if you have genuine unlisted experience with this requirement."
            if req.tier == RequirementTier.MANDATORY:
                missing_mandatory.append(req.requirement)
            if req.category in ("Programming Language", "Cloud Platform", "Framework", "Tool & Technology"):
                missing_tech.append(req.requirement)

        items.append(
            GapItem(
                jd_requirement=req.requirement,
                tier=req.tier,
                resume_evidence=evidence,
                match_status=status,
                gap_type=gap_type,
                recommendation=recommendation,
            )
        )

    # Check weak bullets (no strong action verb or missing quantified impact)
    weak_verbs = ("helped", "worked on", "assisted", "responsible for", "joined")
    for exp in parsed_resume.experiences:
        for b in exp.bullets:
            b_low = b.lower().strip()
            if any(b_low.startswith(v) for v in weak_verbs):
                weak_descriptions.append(f"Weak opening verb in '{exp.title}': \"{b[:100]}...\"")
            if not re.search(r"\b\d+(?:\.\d+)?(?:\+|%|x|M|K)\b", b):
                missing_quantified.append(f"Consider adding factual scope/outcome if available for: \"{b[:90]}...\"")

    if not parsed_resume.summary:
        positioning.append("Add a concise 2–3 line Professional Summary tailored to the target role.")

    matched_cnt = sum(1 for i in items if i.match_status == MatchStatus.STRONG_MATCH)
    partial_cnt = sum(1 for i in items if i.match_status == MatchStatus.PARTIAL_MATCH)
    missing_cnt = sum(1 for i in items if i.match_status == MatchStatus.MISSING)

    return GapAnalysisResult(
        items=items,
        missing_mandatory_skills=missing_mandatory,
        missing_technical_keywords=missing_tech,
        weak_descriptions=weak_descriptions[:6],
        missing_quantified_opportunities=missing_quantified[:5],
        positioning_opportunities=positioning[:6],
        matched_count=matched_cnt,
        partial_count=partial_cnt,
        missing_count=missing_cnt,
    )
