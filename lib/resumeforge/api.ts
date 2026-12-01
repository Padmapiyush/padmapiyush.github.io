import {
  ATSEvaluationResult,
  DashboardResponse,
  GapAnalysisResult,
  JDAnalysisResult,
  LatexValidationResult,
  OptimizeResumeResponse,
  PDFValidationReport,
  ParsedResume,
  ResumeVersionSummary,
} from "./types";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_RESUMEFORGE_API_URL || "http://localhost:8000";

async function requestJson<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers || {}),
    },
  });
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const err = await res.json();
      if (err?.detail) detail = err.detail;
    } catch {
      // ignore json parse error
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export async function fetchDashboard(): Promise<DashboardResponse> {
  return requestJson<DashboardResponse>("/api/dashboard");
}

export async function uploadFile(file: File): Promise<{
  filename: string;
  source_type: string;
  size_bytes: number;
  content: string;
}> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${API_BASE_URL}/api/resume/upload`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Upload failed (${res.status})`);
  }
  return res.json();
}

export async function analyzeJD(jdText: string): Promise<JDAnalysisResult> {
  return requestJson<JDAnalysisResult>("/api/jd/analyze", {
    method: "POST",
    body: JSON.stringify({ jd_text: jdText }),
  });
}

export async function parseResume(
  sourceText: string,
  sourceType = "tex"
): Promise<ParsedResume> {
  return requestJson<ParsedResume>("/api/resume/parse", {
    method: "POST",
    body: JSON.stringify({ source_text: sourceText, source_type: sourceType }),
  });
}

export async function analyzeGap(
  jdAnalysis: JDAnalysisResult,
  parsedResume: ParsedResume
): Promise<GapAnalysisResult> {
  return requestJson<GapAnalysisResult>("/api/resume/gap-analysis", {
    method: "POST",
    body: JSON.stringify({ jd_analysis: jdAnalysis, parsed_resume: parsedResume }),
  });
}

export async function optimizeResume(payload: {
  project_id?: string;
  jd_text: string;
  latex_source: string;
  jd_analysis?: JDAnalysisResult;
  parsed_resume?: ParsedResume;
  gap_analysis?: GapAnalysisResult;
  provider?: string;
}): Promise<OptimizeResumeResponse> {
  return requestJson<OptimizeResumeResponse>("/api/resume/optimize", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function validateLatex(latexSource: string): Promise<LatexValidationResult> {
  return requestJson<LatexValidationResult>("/api/latex/validate", {
    method: "POST",
    body: JSON.stringify({ latex_source: latexSource }),
  });
}

export async function compileLatex(payload: {
  project_id?: string;
  version_id?: string;
  latex_source: string;
  expected_keywords?: string[];
}): Promise<{
  version_id: string;
  project_id: string;
  pdf_validation: PDFValidationReport;
  pdf_download_url: string;
  latex_download_url: string;
}> {
  return requestJson("/api/latex/compile", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function evaluateATS(payload: {
  jd_analysis: JDAnalysisResult;
  parsed_resume: ParsedResume;
  latex_source?: string;
}): Promise<ATSEvaluationResult> {
  return requestJson<ATSEvaluationResult>("/api/ats/evaluate", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function fetchProjectVersions(
  projectId: string
): Promise<ResumeVersionSummary[]> {
  return requestJson<ResumeVersionSummary[]>(`/api/resume/${projectId}/versions`);
}

export async function fetchVersionDetails(identifier: string): Promise<any> {
  return requestJson(`/api/resume/${identifier}`);
}

export function getDownloadUrl(relativePath: string): string {
  if (relativePath.startsWith("http")) return relativePath;
  return `${API_BASE_URL}${relativePath}`;
}
