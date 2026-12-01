import { describe, it, expect } from "vitest";
import {
  clientAnalyzeJD,
  clientParseResume,
  clientAnalyzeGap,
  clientEvaluateATS,
  clientValidateLatex,
} from "../../lib/resumeforge/clientEngine";
import { SAMPLE_JD_TEXT, SAMPLE_LATEX_RESUME } from "../../lib/resumeforge/types";

describe("ResumeForge Browser-Native Production Engine", () => {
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

  it("computes gap analysis and deterministic 100-point ATS scores", () => {
    const jd = clientAnalyzeJD(SAMPLE_JD_TEXT);
    const parsed = clientParseResume(SAMPLE_LATEX_RESUME, "tex");
    const gap = clientAnalyzeGap(jd, parsed);
    expect(gap.matched_count).toBeGreaterThan(0);

    const ats = clientEvaluateATS(jd, parsed);
    expect(ats.jd_alignment_score).toBeGreaterThan(0);
    expect(ats.jd_alignment_score).toBeLessThanOrEqual(100);
    expect(ats.ats_compatibility_score).toBeGreaterThan(0);
    expect(ats.category_breakdown.reduce((acc, c) => acc + c.max_score, 0)).toBe(100);
  });

  it("validates LaTeX syntax and blocks shell escape", () => {
    expect(clientValidateLatex(SAMPLE_LATEX_RESUME).is_valid).toBe(true);
    const bad = clientValidateLatex(String.raw`\documentclass{article}\begin{document}\write18{ls}\end{document}`);
    expect(bad.is_valid).toBe(false);
    expect(bad.security_issues.length).toBeGreaterThan(0);
  });
});
