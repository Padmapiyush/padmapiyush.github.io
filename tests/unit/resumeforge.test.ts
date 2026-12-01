import { describe, it, expect } from "vitest";
import {
  clientAnalyzeJD,
  clientParseResume,
  clientAnalyzeGap,
  clientEvaluateATS,
  clientValidateLatex,
} from "../../lib/resumeforge/clientEngine";
import {
  computeJDRelevanceScore,
  getOntologySynonyms,
  verifyFactualPreservation,
} from "../../lib/resumeforge/semanticEngine";
import { SAMPLE_JD_TEXT, SAMPLE_LATEX_RESUME } from "../../lib/resumeforge/types";

describe("ResumeForge Hybrid Semantic & Production Engine", () => {
  it("analyzes JD requirements and categorizes skills", () => {
    const jd = clientAnalyzeJD(SAMPLE_JD_TEXT);
    expect(jd.job_title).toContain("Data");
    expect(jd.programming_languages).toContain("SQL");
    expect(jd.programming_languages).toContain("Python");
    expect(jd.categorized_requirements.length).toBeGreaterThan(0);
  });

  it("parses Jake Gutierrez LaTeX resume accurately without leaking comments", () => {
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
  });

  it("computes gap analysis and deterministic 100-point ATS scores with ontology support", () => {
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

    // Reject dropped metric
    const droppedMetric = verifyFactualPreservation(
      orig,
      "Automated reporting workflows using Python, significantly reducing manual effort.",
      ["AWS Glue"]
    );
    expect(droppedMetric.valid).toBe(false);

    // Reject fabricated missing skill
    const fabricatedSkill = verifyFactualPreservation(
      orig,
      "Automated reporting workflows using Python and AWS Glue, reducing manual effort by 95%.",
      ["AWS Glue"]
    );
    expect(fabricatedSkill.valid).toBe(false);

    // Accept valid factual rewrite preserving metric
    const validRewrite = verifyFactualPreservation(
      orig,
      "Engineered automated reporting pipelines in Python, slashing manual effort by 95%.",
      ["AWS Glue"]
    );
    expect(validRewrite.valid).toBe(true);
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
