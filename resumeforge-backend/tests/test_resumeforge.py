from pathlib import Path
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services.ats_scorer import evaluate_ats_alignment
from app.services.gap_analyzer import analyze_resume_gaps
from app.services.jd_analyzer import analyze_job_description
from app.services.latex_compiler import validate_latex_source
from app.services.resume_parser import parse_resume

client = TestClient(app)

SAMPLE_LATEX_STANDARD = r"""
\documentclass[letterpaper,11pt]{article}
\usepackage[empty]{fullpage}
\usepackage{titlesec}
\usepackage[hidelinks]{hyperref}
\newcommand{\resumeItem}[1]{\item\small{#1 \vspace{-2pt}}}
\newcommand{\resumeSubheading}[4]{\item \textbf{#1} | #2 \\ \textit{#3} | #4}
\begin{document}
\begin{center}
    \textbf{\Huge \scshape Padmapiyush Pathak} \\ \vspace{1pt}
    \small 9532683568 $|$ \href{mailto:thepadmapiyush@gmail.com}{thepadmapiyush@gmail.com} $|$
    \href{https://linkedin.com/in/padmapiyush}{linkedin.com/in/padmapiyush}
\end{center}
\section{Professional Summary}
Data Analyst with experience in SQL, Python, Power BI, and ETL pipelines.
\section{Experience}
\begin{itemize}
\resumeSubheading{Data Analyst}{June 2025 -- Present}{IDEMIA Public Security}{Noida, India}
\begin{itemize}
\resumeItem{Designed and published over 20 Power BI dashboards, enhancing KPI visibility for stakeholders.}
\resumeItem{Automated reporting workflows using SQL and Python, reducing manual effort by 95\%.}
\resumeItem{Built Azure Data Factory and Databricks PySpark ETL pipelines processing 10M+ daily records.}
\end{itemize}
\resumeSubheading{Data Analyst}{June 2024 -- May 2025}{IDEMIA}{Noida, India}
\begin{itemize}
\resumeItem{Led A/B testing initiatives optimizing vendor selection, achieving 12\% cost reduction and 8\% faster delivery.}
\end{itemize}
\end{itemize}
\section{Education}
\begin{itemize}
\resumeSubheading{Galgotias College of Engineering and Technology}{2022 -- 2025}{Master of Computer Applications (MCA)}{Greater Noida}
\end{itemize}
\end{document}
"""

SAMPLE_LATEX_TWOCOLUMN = r"""
\documentclass[10pt,twocolumn]{article}
\usepackage{multicol}
\usepackage{hyperref}
\begin{document}
\section{Summary}
Analytics engineer skilled in SQL and Python.
\section{Experience}
\begin{itemize}
\item Built Power BI dashboards and automated SQL reporting.
\end{itemize}
\end{document}
"""

SAMPLE_JD = """
Job Title: Senior Data Analyst
Company: Global FinTech Corp
Responsibilities:
- Design and maintain executive Power BI dashboards and SQL reporting models.
- Build and optimize ETL pipelines using Python, PySpark, and Azure Data Factory.
- Conduct A/B testing to drive cost optimization and operational SLA improvements.
Required Qualifications:
- 2+ years of experience with SQL, Python, and Power BI.
- Experience with Azure Data Factory or Databricks.
Preferred Qualifications:
- Knowledge of Tableau, AWS Glue, and Apache Airflow.
"""


def test_health_endpoint():
    resp = client.get("/api/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "healthy"
    assert "latex_compiler" in data


def test_jd_keyword_extraction():
    jd = analyze_job_description(SAMPLE_JD)
    assert jd.job_title == "Senior Data Analyst"
    assert jd.company_name == "Global FinTech Corp"
    assert "SQL" in jd.programming_languages
    assert "Python" in jd.programming_languages
    assert "Power BI" in jd.tools_and_technologies
    assert len(jd.categorized_requirements) > 0


def test_resume_parsing_standard_and_twocolumn():
    parsed = parse_resume(SAMPLE_LATEX_STANDARD, source_type="tex")
    assert parsed.latex_metadata.is_latex is True
    assert parsed.latex_metadata.document_class == "article"
    assert parsed.latex_metadata.has_hyperlinks is True
    assert "resumeItem" in parsed.latex_metadata.custom_commands
    assert len(parsed.experiences) == 2
    assert "thepadmapiyush@gmail.com" in parsed.personal_info.get("email", "")

    parsed_two = parse_resume(SAMPLE_LATEX_TWOCOLUMN, source_type="tex")
    assert parsed_two.latex_metadata.has_two_columns is True


def test_gap_analysis_no_fabrication():
    jd = analyze_job_description(SAMPLE_JD)
    parsed = parse_resume(SAMPLE_LATEX_STANDARD, source_type="tex")
    gap = analyze_resume_gaps(jd, parsed)
    assert gap.matched_count >= 3
    missing_aws = [i for i in gap.items if i.jd_requirement.lower() == "aws glue"]
    if missing_aws:
        assert missing_aws[0].match_status.value == "Missing"
        assert "Do not fabricate" in missing_aws[0].recommendation


def test_ats_scoring_weights_and_dual_scores():
    jd = analyze_job_description(SAMPLE_JD)
    parsed = parse_resume(SAMPLE_LATEX_STANDARD, source_type="tex")
    ats = evaluate_ats_alignment(jd, parsed, latex_source=SAMPLE_LATEX_STANDARD)
    assert 0 <= ats.jd_alignment_score <= 100
    assert 0 <= ats.ats_compatibility_score <= 100
    total_max = sum(c.max_score for c in ats.category_breakdown)
    assert total_max == 100.0
    assert "not an official score" in ats.disclaimer.lower()


def test_latex_security_validation():
    bad_tex = r"\documentclass{article}\begin{document}\write18{rm -rf /}\end{document}"
    val = validate_latex_source(bad_tex)
    assert val.is_valid is False
    assert len(val.security_issues) > 0

    good_val = validate_latex_source(SAMPLE_LATEX_STANDARD)
    assert good_val.is_valid is True


def test_end_to_end_optimize_compile_and_download():
    resp = client.post(
        "/api/resume/optimize",
        json={
            "jd_text": SAMPLE_JD,
            "latex_source": SAMPLE_LATEX_STANDARD,
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["version_number"] >= 1
    assert "\\documentclass[letterpaper,11pt]{article}" in data["optimized_latex"]
    assert data["pdf_validation"]["compiled"] is True
    assert data["pdf_validation"]["page_count"] >= 1
    assert data["pdf_validation"]["extracted_char_count"] > 150

    # Verify PDF and LaTeX downloads work
    pdf_resp = client.get(data["pdf_download_url"])
    assert pdf_resp.status_code == 200
    assert pdf_resp.headers["content-type"] == "application/pdf"
    assert pdf_resp.content[:4] == b"%PDF"

    tex_resp = client.get(data["latex_download_url"])
    assert tex_resp.status_code == 200
    assert b"\\documentclass" in tex_resp.content

    # Verify version history endpoint
    ver_resp = client.get(f"/api/resume/{data['project_id']}/versions")
    assert ver_resp.status_code == 200
    assert len(ver_resp.json()) >= 1
