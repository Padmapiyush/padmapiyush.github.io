from __future__ import annotations

import re
from typing import Dict, List, Optional, Tuple

from app.models.schemas import (
    CategorizedRequirement,
    JDAnalysisResult,
    RequirementTier,
)
from app.services.llm_provider import get_llm_provider

PROGRAMMING_LANGUAGES = [
    "Python", "SQL", "T-SQL", "PL/SQL", "PySpark", "Java", "Scala", "R",
    "JavaScript", "TypeScript", "C++", "C#", "Go", "Bash", "Shell", "PHP",
]

FRAMEWORKS_AND_LIBS = [
    "FastAPI", "Django", "Flask", "React", "Next.js", "Pandas", "NumPy",
    "Scikit-learn", "PyTorch", "TensorFlow", "dbt", "Airflow", "Apache Airflow",
    "Spark", "Apache Spark", "Spark Structured Streaming", "Kafka", "Apache Kafka",
    "LangChain", "Tailwind CSS", "DAX",
]

CLOUD_PLATFORMS = [
    "Azure", "Microsoft Azure", "Azure Data Factory", "ADF", "Azure Databricks",
    "Databricks", "ADLS", "ADLS Gen2", "Azure Synapse", "Azure Key Vault",
    "AWS", "Amazon Web Services", "AWS Glue", "AWS S3", "Redshift", "EMR",
    "GCP", "Google Cloud", "BigQuery", "Snowflake", "Delta Lake",
]

TOOLS_AND_TECH = [
    "Power BI", "Tableau", "Excel", "Advanced Excel", "Looker", "Grafana",
    "Graphite", "Docker", "Kubernetes", "Terraform", "Ansible", "Git",
    "GitHub", "GitHub Actions", "CI/CD", "PostgreSQL", "MySQL", "SQL Server",
    "MongoDB", "Redis", "Oracle", "SSIS", "SSRS", "ETL", "ELT", "ETL/ELT",
    "A/B Testing", "Data Modeling", "Data Warehousing", "Medallion Architecture",
]

SOFT_SKILLS = [
    "Communication", "Stakeholder Management", "Cross-functional Collaboration",
    "Problem Solving", "Analytical Thinking", "Leadership", "Mentoring",
    "Presentation", "Storytelling", "Attention to Detail", "Agile", "Scrum",
]

CERTIFICATION_PATTERNS = [
    "Google Data Analytics", "Azure Data Engineer", "DP-203", "PL-300",
    "AWS Certified", "Databricks Certified", "Snowflake", "PMP", "Scrum",
]


def _extract_matching_terms(text: str, vocab: List[str]) -> List[str]:
    found: List[str] = []
    lower_text = text.lower()
    for term in vocab:
        # Word-boundary-aware check
        escaped = re.escape(term.lower())
        if re.search(rf"(?<![a-z0-9]){escaped}(?![a-z0-9])", lower_text):
            if term not in found:
                found.append(term)
    return found


def _extract_job_title_and_company(jd_text: str) -> Tuple[str, Optional[str]]:
    lines = [ln.strip() for ln in jd_text.splitlines() if ln.strip()]
    title = "Target Data Role"
    company: Optional[str] = None

    for ln in lines[:8]:
        m_title = re.match(r"^(?:job\s*title|role|position)\s*[:\-]\s*(.+)$", ln, re.I)
        if m_title:
            title = m_title.group(1).strip()
            continue
        m_comp = re.match(r"^(?:company|organization|employer)\s*[:\-]\s*(.+)$", ln, re.I)
        if m_comp:
            company = m_comp.group(1).strip()
            continue

    if title == "Target Data Role" and lines:
        first = lines[0]
        if len(first) <= 80 and not first.lower().startswith(("about ", "we are ", "job description")):
            if " at " in first:
                parts = first.split(" at ", 1)
                title = parts[0].strip()
                company = company or parts[1].strip()
            elif " - " in first:
                parts = first.split(" - ", 1)
                title = parts[0].strip()
                if len(parts[1]) < 40:
                    company = company or parts[1].strip()
            else:
                title = first

    return title, company


def _extract_experience_req(jd_text: str) -> Optional[str]:
    m = re.search(r"(\d+\s*(?:\+|to|\-)?\s*\d*\s*years?\s+(?:of\s+)?(?:relevant\s+|hands-on\s+)?experience)", jd_text, re.I)
    if m:
        return m.group(1).strip()
    return None


def _extract_education_reqs(jd_text: str) -> List[str]:
    reqs: List[str] = []
    patterns = [
        r"Bachelor'?s?\s+(?:degree\s+)?in\s+[A-Za-z,\s&/]+",
        r"Master'?s?\s+(?:degree\s+)?in\s+[A-Za-z,\s&/]+",
        r"(?:B\.?Tech|M\.?Tech|MCA|BCA|B\.?S\.?|M\.?S\.?)\s+(?:in\s+[A-Za-z,\s&]+)?",
    ]
    for pat in patterns:
        for m in re.finditer(pat, jd_text, re.I):
            val = re.sub(r"\s+", " ", m.group(0)).strip(" .,;")
            if val and val not in reqs and len(val) < 90:
                reqs.append(val)
    return reqs[:4]


def _classify_sentences(jd_text: str) -> Dict[str, List[str]]:
    mandatory: List[str] = []
    preferred: List[str] = []
    responsibilities: List[str] = []

    current_bucket = "general"
    for raw_line in jd_text.splitlines():
        line = raw_line.strip(" \t•-*")
        if not line:
            continue
        low = line.lower()
        if any(h in low for h in ["responsibilit", "what you will do", "key duties", "day-to-day"]):
            current_bucket = "resp"
            if len(line) < 45:
                continue
        elif any(h in low for h in ["required", "mandatory", "must have", "minimum qualification", "basic qualification"]):
            current_bucket = "mand"
            if len(line) < 45:
                continue
        elif any(h in low for h in ["preferred", "nice to have", "bonus", "plus", "desired"]):
            current_bucket = "pref"
            if len(line) < 45:
                continue

        if len(line) < 12:
            continue

        if current_bucket == "resp":
            responsibilities.append(line)
        elif current_bucket == "mand" or any(k in low for k in ["must have", "required", "minimum", "mandatory"]):
            mandatory.append(line)
        elif current_bucket == "pref" or any(k in low for k in ["preferred", "nice to have", "plus", "bonus"]):
            preferred.append(line)

    return {
        "mandatory": mandatory[:12],
        "preferred": preferred[:10],
        "responsibilities": responsibilities[:12],
    }


def analyze_job_description(jd_text: str, provider_override: Optional[str] = None) -> JDAnalysisResult:
    """Specialized JD Extraction Agent (LLM structured JSON + deterministic fallback)."""
    provider = get_llm_provider(provider_override)
    if provider.is_available():
        system_prompt = (
            "You are a specialized ATS Job Description Extraction Agent. "
            "Extract structured requirements from the JD into strict JSON. "
            "Do NOT treat filler words as keywords. Categorize requirements as Mandatory, Important, Preferred, or Optional."
        )
        user_prompt = (
            "Return JSON with keys: job_title, company_name, required_experience, "
            "mandatory_qualifications (list), preferred_qualifications (list), technical_skills (list), "
            "programming_languages (list), frameworks (list), cloud_platforms (list), tools_and_technologies (list), "
            "responsibilities (list), soft_skills (list), industry_keywords (list), certifications (list), "
            "education_requirements (list), categorized_requirements (list of {requirement, category, tier, weight}).\n\n"
            f"JOB DESCRIPTION:\n{jd_text[:12000]}"
        )
        llm_data = provider.generate_json(system_prompt, user_prompt)
        if llm_data and llm_data.get("job_title"):
            try:
                llm_data["analysis_mode"] = "openai_structured"
                return JDAnalysisResult(**llm_data)
            except Exception:
                pass

    # Deterministic NLP extraction fallback
    title, company = _extract_job_title_and_company(jd_text)
    exp_req = _extract_experience_req(jd_text)
    edu_reqs = _extract_education_reqs(jd_text)
    langs = _extract_matching_terms(jd_text, PROGRAMMING_LANGUAGES)
    frameworks = _extract_matching_terms(jd_text, FRAMEWORKS_AND_LIBS)
    clouds = _extract_matching_terms(jd_text, CLOUD_PLATFORMS)
    tools = _extract_matching_terms(jd_text, TOOLS_AND_TECH)
    soft = _extract_matching_terms(jd_text, SOFT_SKILLS)
    certs = _extract_matching_terms(jd_text, CERTIFICATION_PATTERNS)

    tech_skills: List[str] = []
    for item in langs + frameworks + clouds + tools:
        if item not in tech_skills:
            tech_skills.append(item)

    sections = _classify_sentences(jd_text)
    mandatory_quals = sections["mandatory"]
    preferred_quals = sections["preferred"]
    responsibilities = sections["responsibilities"]

    # Build weighted categorized requirements without treating every word equally
    categorized: List[CategorizedRequirement] = []
    mandatory_block = " ".join(mandatory_quals).lower()
    preferred_block = " ".join(preferred_quals).lower()

    for skill in tech_skills:
        s_low = skill.lower()
        if s_low in mandatory_block or re.search(rf"(?:strong|proficient|required|must).{{0,40}}{re.escape(s_low)}", jd_text.lower()):
            tier = RequirementTier.MANDATORY
            weight = 1.5
        elif s_low in preferred_block or re.search(rf"(?:preferred|plus|bonus|nice).{{0,40}}{re.escape(s_low)}", jd_text.lower()):
            tier = RequirementTier.PREFERRED
            weight = 0.75
        else:
            tier = RequirementTier.IMPORTANT
            weight = 1.0

        cat = (
            "Programming Language" if skill in langs
            else "Cloud Platform" if skill in clouds
            else "Framework" if skill in frameworks
            else "Tool & Technology"
        )
        categorized.append(
            CategorizedRequirement(
                requirement=skill,
                category=cat,
                tier=tier,
                weight=weight,
            )
        )

    for soft_skill in soft:
        categorized.append(
            CategorizedRequirement(
                requirement=soft_skill,
                category="Soft Skill",
                tier=RequirementTier.OPTIONAL,
                weight=0.5,
            )
        )

    industry_keywords = [
        kw for kw in [
            "KPI", "SLA", "ROI", "Business Intelligence", "Data Quality",
            "Data Governance", "Data Lineage", "Pipeline Orchestration",
            "Stakeholder Reporting", "Cost Optimization", "Analytics",
        ]
        if kw.lower() in jd_text.lower()
    ]

    return JDAnalysisResult(
        job_title=title,
        company_name=company,
        required_experience=exp_req,
        mandatory_qualifications=mandatory_quals,
        preferred_qualifications=preferred_quals,
        technical_skills=tech_skills,
        programming_languages=langs,
        frameworks=frameworks,
        cloud_platforms=clouds,
        tools_and_technologies=tools,
        responsibilities=responsibilities,
        soft_skills=soft,
        industry_keywords=industry_keywords,
        certifications=certs,
        education_requirements=edu_reqs,
        categorized_requirements=categorized,
        analysis_mode="deterministic",
    )
