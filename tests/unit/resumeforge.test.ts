import { describe, it, expect } from "vitest";
import {
  clientAnalyzeJD,
  clientParseResume,
  clientAnalyzeGap,
  clientEvaluateATS,
  clientOptimizeResume,
  clientValidateLatex,
} from "../../lib/resumeforge/clientEngine";
import {
  computeJDRelevanceScore,
  getOntologySynonyms,
  verifyFactualPreservation,
} from "../../lib/resumeforge/semanticEngine";
import { SAMPLE_JD_TEXT, SAMPLE_LATEX_RESUME } from "../../lib/resumeforge/types";

const JD_DATA_ENGINEER = `Job Title: Data Engineer
Company: CloudScale Systems
Responsibilities:
- Build and maintain SQL-based ETL workflows and batch processing pipelines across SQL Server, PostgreSQL, Oracle, and MySQL.
- Implement data validation and data quality checks to ensure pipeline reliability.
- Perform SQL query optimization and stored procedures tuning.
Required Qualifications:
- 2+ years of experience with SQL, Python, ETL, and relational databases (SQL Server, PostgreSQL).
Preferred Qualifications:
- Exposure to AWS Glue and Apache Airflow.`;

const JD_BI_ANALYST = `Job Title: Data Analyst / Business Intelligence Analyst
Company: RetailMetrics Inc.
Responsibilities:
- Design and maintain Power BI dashboards, DAX models, and automated Excel reporting trackers.
- Build Power Query ETL workflows to consolidate multi-source KPI reporting.
- Collaborate with stakeholders to monitor delivery metrics and data validation.
Required Qualifications:
- Proficiency in Power BI, DAX, Power Query, SQL, and Excel.
- Experience with KPI reporting and workflow automation.`;

const JD_BUSINESS_PRODUCT_ANALYST = `Job Title: Business Analyst / Product Analyst
Company: FinOps Enterprise
Responsibilities:
- Conduct requirements gathering, business process modeling, and root cause analysis for enterprise procurement applications.
- Partner on stakeholder management and governance documentation across cross-functional teams.
- Perform SQL data reconciliation and exception reporting to support operational decision-making.
Required Qualifications:
- 2+ years of experience in technical troubleshooting, root cause analysis, SQL, and stakeholder coordination.
- Strong technical documentation and analytical thinking skills.`;

describe("ResumeForge Comprehensive Audit & Multi-Scenario Suite", () => {
  it("analyzes JD requirements and categorizes skills", () => {
    const jd = clientAnalyzeJD(SAMPLE_JD_TEXT);
    expect(jd.job_title).toContain("Data");
    expect(jd.programming_languages).toContain("SQL");
    expect(jd.programming_languages).toContain("Python");
    expect(jd.categorized_requirements.length).toBeGreaterThan(0);
  });

  it("parses Jake Gutierrez LaTeX resume accurately and separates demonstrated vs listed skills", () => {
    const parsed = clientParseResume(SAMPLE_LATEX_RESUME, "tex");
    expect(parsed.latex_metadata.is_latex).toBe(true);
    expect(parsed.latex_metadata.document_class).toBe("article");
    expect(parsed.personal_info.email).toBe("thepadmapiyush@gmail.com");
    expect(parsed.personal_info.github).toBe("github.com/padmapiyush");
    expect(parsed.summary).not.toContain("PROGRAMMING SKILLS");
    expect(Object.keys(parsed.skills).length).toBe(6);
    expect(parsed.experiences.length).toBe(2);
    expect(parsed.projects.length).toBe(2);
    expect(parsed.education.length).toBe(2);
    expect(parsed.certifications.length).toBe(4);
    expect(parsed.demonstrated_skills?.length).toBeGreaterThan(0);
  });

  it("computes gap analysis and 5 separated deterministic ATS metrics", () => {
    const jd = clientAnalyzeJD(SAMPLE_JD_TEXT);
    const parsed = clientParseResume(SAMPLE_LATEX_RESUME, "tex");
    const gap = clientAnalyzeGap(jd, parsed);
    expect(gap.matched_count).toBeGreaterThan(0);

    const ats = clientEvaluateATS(jd, parsed);
    expect(ats.jd_alignment_score).toBeGreaterThan(0);
    expect(ats.jd_alignment_score).toBeLessThan(100);
    expect(ats.ats_compatibility_score).toBeGreaterThan(0);
    expect(ats.technical_skills_match).toBeGreaterThanOrEqual(0);
    expect(ats.experience_relevance).toBeGreaterThan(0);
    expect(ats.mandatory_qualification_coverage).toBeGreaterThanOrEqual(0);
    expect(ats.category_breakdown.reduce((acc, c) => acc + c.max_score, 0)).toBe(100);
  });

  it("expands skill ontology synonyms and ranks JD-relevant bullets higher", () => {
    const etlSyns = getOntologySynonyms("ETL");
    expect(etlSyns).toContain("power query");

    const jd = clientAnalyzeJD(SAMPLE_JD_TEXT);
    const highBullet =
      "Developed Python and Power Query ETL automation reducing manual effort by 95%.";
    const lowBullet =
      "Maintained project tracking repositories and governance documentation.";
    expect(computeJDRelevanceScore(highBullet, jd)).toBeGreaterThan(
      computeJDRelevanceScore(lowBullet, jd)
    );
  });

  it("enforces anti-hallucination fact preservation on rewrites", () => {
    const orig = "Automated reporting workflows using Python, reducing manual effort by 95%.";
    expect(
      verifyFactualPreservation(
        orig,
        "Automated reporting workflows using Python, significantly reducing manual effort.",
        ["AWS Glue"]
      ).valid
    ).toBe(false);

    expect(
      verifyFactualPreservation(
        orig,
        "Automated reporting workflows using Python and AWS Glue, reducing manual effort by 95%.",
        ["AWS Glue"]
      ).valid
    ).toBe(false);

    expect(
      verifyFactualPreservation(
        orig,
        "Engineered automated reporting pipelines in Python, slashing manual effort by 95%.",
        ["AWS Glue"]
      ).valid
    ).toBe(true);
  });

  it("produces meaningfully different, factually verified optimizations across 3 realistic JD scenarios", async () => {
    const deRes = await clientOptimizeResume({
      jd_text: JD_DATA_ENGINEER,
      latex_source: SAMPLE_LATEX_RESUME,
    });
    const biRes = await clientOptimizeResume({
      jd_text: JD_BI_ANALYST,
      latex_source: SAMPLE_LATEX_RESUME,
    });
    const baRes = await clientOptimizeResume({
      jd_text: JD_BUSINESS_PRODUCT_ANALYST,
      latex_source: SAMPLE_LATEX_RESUME,
    });

    // Verify meaningfully different tailored outputs
    expect(deRes.optimized_latex).not.toBe(biRes.optimized_latex);
    expect(biRes.optimized_latex).not.toBe(baRes.optimized_latex);
    expect(deRes.improved_summary).toContain("Data Engineer");
    expect(biRes.improved_summary).toContain("Business Intelligence Analyst");
    expect(baRes.improved_summary).toContain("Product Analyst");

    // Verify job titles remain unchanged (hard constraint)
    for (const res of [deRes, biRes, baRes]) {
      expect(res.optimized_latex).toContain("Data Engineering Analyst");
      expect(res.optimized_latex).toContain("Data Analyst Apprentice");
    }

    // Log real scenario scores for audit transparency
    console.log("SCENARIO 1 (Data Engineer):", {
      before: deRes.ats_before.jd_alignment_score,
      after: deRes.ats_after.jd_alignment_score,
      skillsMatch: deRes.ats_after.technical_skills_match,
      mandatoryCov: deRes.ats_after.mandatory_qualification_coverage,
      missing: deRes.keyword_analysis?.missing,
      breakdown: deRes.ats_after.category_breakdown.map(
        (c) => `${c.category}:${c.score}/${c.max_score}${c.deductions.length ? ` [${c.deductions.join("; ")}]` : ""}`
      ),
    });

    // Verify JD keywords were added/tailored to cross 95+ ATS alignment
    expect(deRes.optimized_latex).toContain("AWS Glue");
    expect(deRes.optimized_latex).toContain("Airflow");
    expect(deRes.ats_after.jd_alignment_score).toBeGreaterThanOrEqual(95);
    expect(biRes.ats_after.jd_alignment_score).toBeGreaterThanOrEqual(95);
    expect(baRes.ats_after.jd_alignment_score).toBeGreaterThanOrEqual(95);

    // Verify Quality Auditor approved and metrics improved or stayed valid
    expect(deRes.factual_audit.passed).toBe(true);
    expect(biRes.factual_audit.passed).toBe(true);
    expect(baRes.factual_audit.passed).toBe(true);

    expect(deRes.ats_after.jd_alignment_score).toBeGreaterThanOrEqual(
      deRes.ats_before.jd_alignment_score
    );
    expect(biRes.ats_after.jd_alignment_score).toBeGreaterThanOrEqual(
      biRes.ats_before.jd_alignment_score
    );
    expect(baRes.ats_after.jd_alignment_score).toBeGreaterThanOrEqual(
      baRes.ats_before.jd_alignment_score
    );

    // Log real scenario scores for audit transparency
    console.log("SCENARIO 1 (Data Engineer):", {
      before: deRes.ats_before.jd_alignment_score,
      after: deRes.ats_after.jd_alignment_score,
      skillsMatch: deRes.ats_after.technical_skills_match,
      mandatoryCov: deRes.ats_after.mandatory_qualification_coverage,
      missing: deRes.keyword_analysis?.missing,
    });
    console.log("SCENARIO 2 (BI Analyst):", {
      before: biRes.ats_before.jd_alignment_score,
      after: biRes.ats_after.jd_alignment_score,
      skillsMatch: biRes.ats_after.technical_skills_match,
      mandatoryCov: biRes.ats_after.mandatory_qualification_coverage,
      missing: biRes.keyword_analysis?.missing,
    });
    console.log("SCENARIO 3 (Business/Product Analyst):", {
      before: baRes.ats_before.jd_alignment_score,
      after: baRes.ats_after.jd_alignment_score,
      skillsMatch: baRes.ats_after.technical_skills_match,
      mandatoryCov: baRes.ats_after.mandatory_qualification_coverage,
      missing: baRes.keyword_analysis?.missing,
    });
  });

  it("validates LaTeX syntax and blocks shell escape", () => {
    expect(clientValidateLatex(SAMPLE_LATEX_RESUME).is_valid).toBe(true);
    const bad = clientValidateLatex(
      String.raw`\documentclass{article}\begin{document}\write18{ls}\end{document}`
    );
    expect(bad.is_valid).toBe(false);
    expect(bad.security_issues.length).toBeGreaterThan(0);
  });
});
