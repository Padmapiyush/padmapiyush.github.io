from __future__ import annotations

import re
from typing import List, Optional

from app.models.schemas import (
    ATSEvaluationResult,
    CategoryScore,
    JDAnalysisResult,
    ParsedResume,
    RequirementTier,
)

STRONG_ACTION_VERBS = {
    "architected", "automated", "built", "conducted", "created", "delivered",
    "designed", "developed", "drove", "engineered", "established", "evaluated",
    "executed", "formulated", "implemented", "improved", "integrated", "led",
    "maintained", "modeled", "optimized", "orchestrated", "published", "reduced",
    "slashed", "spearheaded", "streamlined", "transformed", "utilized",
}


def _interpret_score(score: float) -> str:
    if score >= 95:
        return "Excellent alignment (95–100)"
    if score >= 85:
        return "Strong alignment (85–94)"
    if score >= 70:
        return "Moderate alignment (70–84)"
    if score >= 50:
        return "Significant gaps (50–69)"
    return "Low alignment (Below 50)"


def evaluate_ats_alignment(
    jd_analysis: JDAnalysisResult,
    parsed_resume: ParsedResume,
    latex_source: Optional[str] = None,
    extracted_pdf_text: Optional[str] = None,
) -> ATSEvaluationResult:
    """
    Independent, deterministic ATS Evaluation Engine.
    Weights:
      - JD Keyword Coverage: 30
      - Experience Relevance: 25
      - Technical Skills Alignment: 15
      - ATS Formatting & Parsing: 15
      - Achievement Quality: 10
      - Education & Qualifications: 5
    Returns two separate scores: JD Alignment Score & ATS Parsing Compatibility Score.
    """
    exp_bullets = [b for exp in parsed_resume.experiences for b in exp.bullets]
    proj_bullets = [b for p in parsed_resume.projects for b in p.bullets]
    all_bullets_text = " ".join(exp_bullets + proj_bullets).lower()
    full_resume_text = (parsed_resume.summary + " " + all_bullets_text + " " + " ".join(parsed_resume.all_skills_flat)).lower()

    mandatory_failures: List[str] = []

    # ---------------------------------------------------------
    # 1. JD Keyword Coverage (30 points)
    # ---------------------------------------------------------
    reqs = jd_analysis.categorized_requirements
    total_weight = sum(r.weight for r in reqs) or 1.0
    earned_weight = 0.0
    kw_evidence: List[str] = []
    kw_deductions: List[str] = []

    for r in reqs:
        term_low = r.requirement.lower()
        in_bullets = bool(re.search(rf"(?<![a-z0-9]){re.escape(term_low)}(?![a-z0-9])", all_bullets_text))
        in_skills = term_low in [s.lower() for s in parsed_resume.all_skills_flat] or term_low in parsed_resume.summary.lower()

        if in_bullets:
            # Full contextual credit
            earned_weight += r.weight
            kw_evidence.append(f"'{r.requirement}' ({r.tier.value}) evidenced in experience/projects.")
        elif in_skills:
            # Partial credit for keyword mention without bullet evidence (rule #5)
            earned_weight += r.weight * 0.65
            kw_deductions.append(f"'{r.requirement}' only in skills/summary; partial credit awarded.")
        else:
            if r.tier == RequirementTier.MANDATORY:
                mandatory_failures.append(f"Missing mandatory requirement: {r.requirement}")
            kw_deductions.append(f"Missing {r.tier.value.lower()} keyword: {r.requirement}.")

    kw_score = round(min(30.0, (earned_weight / total_weight) * 30.0), 1)

    # ---------------------------------------------------------
    # 2. Experience Relevance (25 points)
    # ---------------------------------------------------------
    exp_score = 0.0
    exp_evidence: List[str] = []
    exp_deductions: List[str] = []

    if parsed_resume.experiences:
        title_tokens = set(re.findall(r"[a-z]+", jd_analysis.job_title.lower())) - {"senior", "junior", "i", "ii", "the", "and"}
        best_title_overlap = 0.0
        for exp in parsed_resume.experiences:
            exp_tokens = set(re.findall(r"[a-z]+", exp.title.lower()))
            if title_tokens:
                overlap = len(title_tokens & exp_tokens) / len(title_tokens)
                best_title_overlap = max(best_title_overlap, overlap)

        title_pts = round(best_title_overlap * 8.0, 1)
        exp_score += title_pts
        exp_evidence.append(f"Role title alignment contributed {title_pts}/8.0 pts.")

        # Responsibility alignment
        resp_tokens = set(
            w for r in jd_analysis.responsibilities for w in re.findall(r"[a-z]{4,}", r.lower())
        ) - {"with", "that", "from", "this", "using", "support", "work", "data"}
        if resp_tokens:
            matched_resp = [w for w in resp_tokens if w in all_bullets_text]
            resp_ratio = min(1.0, len(matched_resp) / max(1, min(15, len(resp_tokens))))
            resp_pts = round(resp_ratio * 12.0, 1)
        else:
            resp_pts = 10.0 if len(exp_bullets) >= 4 else 6.0
        exp_score += resp_pts
        exp_evidence.append(f"Responsibility domain alignment: {resp_pts}/12.0 pts.")

        # Depth of experience bullets
        depth_pts = 5.0 if len(exp_bullets) >= 6 else round((len(exp_bullets) / 6.0) * 5.0, 1)
        exp_score += depth_pts
        if depth_pts < 5.0:
            exp_deductions.append("Fewer than 6 detailed experience bullets reduced depth score.")
    else:
        exp_deductions.append("No structured employment history detected.")

    exp_score = round(min(25.0, exp_score), 1)

    # ---------------------------------------------------------
    # 3. Technical Skills Alignment (15 points)
    # ---------------------------------------------------------
    jd_tech = jd_analysis.technical_skills
    tech_evidence: List[str] = []
    tech_deductions: List[str] = []

    if jd_tech:
        matched_tech = [
            t for t in jd_tech
            if re.search(rf"(?<![a-z0-9]){re.escape(t.lower())}(?![a-z0-9])", full_resume_text)
        ]
        tech_ratio = len(matched_tech) / len(jd_tech)
        tech_score = round(tech_ratio * 15.0, 1)
        tech_evidence.append(f"Matched {len(matched_tech)}/{len(jd_tech)} JD technical skills.")
        missing_t = [t for t in jd_tech if t not in matched_tech]
        if missing_t:
            tech_deductions.append(f"Unmatched technical skills: {', '.join(missing_t[:6])}.")
    else:
        tech_score = 13.0 if len(parsed_resume.all_skills_flat) >= 5 else 8.0
        tech_evidence.append("No strict technical skill list in JD; evaluated breadth of candidate skills.")

    # ---------------------------------------------------------
    # 4. ATS Formatting & Parsing (15 points)
    # ---------------------------------------------------------
    fmt_score = 15.0
    fmt_evidence: List[str] = []
    fmt_deductions: List[str] = []

    if parsed_resume.latex_metadata.is_latex:
        if parsed_resume.latex_metadata.has_two_columns:
            fmt_score -= 1.5
            fmt_deductions.append("Multi-column LaTeX layout can occasionally reorder text in legacy ATS parsers (-1.5).")
        else:
            fmt_evidence.append("Single-column linear hierarchy ideal for ATS parsers.")

        if parsed_resume.latex_metadata.section_headings:
            fmt_evidence.append(f"Standard headings detected: {', '.join(parsed_resume.latex_metadata.section_headings[:5])}.")
        else:
            fmt_score -= 2.0
            fmt_deductions.append("Standard \\section headings not detected (-2.0).")
    else:
        fmt_evidence.append("Plain text / PDF structure parsed cleanly.")

    if extracted_pdf_text is not None:
        if len(extracted_pdf_text.strip()) < 150:
            fmt_score -= 5.0
            fmt_deductions.append("Extracted PDF text is dangerously short or unreadable (-5.0).")
        else:
            fmt_evidence.append(f"PDF text extraction verified ({len(extracted_pdf_text)} chars readable).")

    if not parsed_resume.personal_info.get("email"):
        fmt_score -= 1.5
        fmt_deductions.append("Contact email not clearly parsed (-1.5).")

    fmt_score = round(max(0.0, fmt_score), 1)

    # ---------------------------------------------------------
    # 5. Achievement Quality (10 points)
    # ---------------------------------------------------------
    ach_evidence: List[str] = []
    ach_deductions: List[str] = []

    if exp_bullets:
        strong_verb_count = sum(
            1 for b in exp_bullets
            if b.strip().split(" ")[0].lower().rstrip(",.:;") in STRONG_ACTION_VERBS
        )
        quant_count = sum(
            1 for b in exp_bullets
            if re.search(r"\b\d+(?:\.\d+)?(?:\+|%|x|M|K)\b", b)
        )
        verb_pts = round((strong_verb_count / len(exp_bullets)) * 5.0, 1)
        quant_pts = round(min(1.0, quant_count / max(1, min(4, len(exp_bullets)))) * 5.0, 1)
        ach_score = round(min(10.0, verb_pts + quant_pts), 1)
        ach_evidence.append(f"{strong_verb_count}/{len(exp_bullets)} bullets open with strong action verbs.")
        ach_evidence.append(f"{quant_count} bullets include concrete quantified metrics.")
        if verb_pts < 4.0:
            ach_deductions.append("Some bullets lack strong opening action verbs.")
        if quant_pts < 4.0:
            ach_deductions.append("Additional factual business outcomes/metrics would strengthen impact.")
    else:
        ach_score = 2.0
        ach_deductions.append("No experience bullets available to evaluate achievement quality.")

    # ---------------------------------------------------------
    # 6. Education & Qualifications (5 points)
    # ---------------------------------------------------------
    edu_score = 0.0
    edu_evidence: List[str] = []
    edu_deductions: List[str] = []

    if parsed_resume.education:
        edu_score += 3.5
        edu_evidence.append(f"Academic degree verified ({parsed_resume.education[0].degree[:60]}).")
    else:
        edu_deductions.append("No academic degree section detected (-3.5).")

    if parsed_resume.certifications or not jd_analysis.certifications:
        edu_score += 1.5
        if parsed_resume.certifications:
            edu_evidence.append(f"{len(parsed_resume.certifications)} certification(s) verified.")
    else:
        edu_deductions.append("JD mentions certifications not found in resume (-1.5).")

    edu_score = round(min(5.0, edu_score), 1)

    # ---------------------------------------------------------
    # Dual Scores: JD Alignment Score vs ATS Parsing Compatibility
    # ---------------------------------------------------------
    total_jd_alignment = round(
        kw_score + exp_score + tech_score + fmt_score + ach_score + edu_score,
        1,
    )

    # ATS Parsing Compatibility focuses on formatting, text extraction, dates, headings, and hyperlinks
    ats_compat = round(min(100.0, (fmt_score / 15.0) * 80.0 + (20.0 if parsed_resume.experiences else 10.0)), 1)

    confidence = "High" if (len(reqs) >= 5 and len(exp_bullets) >= 3) else "Medium" if len(reqs) >= 2 else "Low"

    breakdown = [
        CategoryScore(
            category="JD Keyword Coverage",
            score=kw_score,
            max_score=30.0,
            evidence=kw_evidence[:5],
            deductions=kw_deductions[:5],
        ),
        CategoryScore(
            category="Experience Relevance",
            score=exp_score,
            max_score=25.0,
            evidence=exp_evidence,
            deductions=exp_deductions,
        ),
        CategoryScore(
            category="Technical Skills Alignment",
            score=tech_score,
            max_score=15.0,
            evidence=tech_evidence,
            deductions=tech_deductions,
        ),
        CategoryScore(
            category="ATS Formatting and Parsing",
            score=fmt_score,
            max_score=15.0,
            evidence=fmt_evidence,
            deductions=fmt_deductions,
        ),
        CategoryScore(
            category="Achievement Quality",
            score=ach_score,
            max_score=10.0,
            evidence=ach_evidence,
            deductions=ach_deductions,
        ),
        CategoryScore(
            category="Education and Qualifications",
            score=edu_score,
            max_score=5.0,
            evidence=edu_evidence,
            deductions=edu_deductions,
        ),
    ]

    return ATSEvaluationResult(
        jd_alignment_score=total_jd_alignment,
        ats_compatibility_score=ats_compat,
        interpretation=_interpret_score(total_jd_alignment),
        scoring_confidence=confidence,
        category_breakdown=breakdown,
        mandatory_qualification_failures=mandatory_failures,
    )
