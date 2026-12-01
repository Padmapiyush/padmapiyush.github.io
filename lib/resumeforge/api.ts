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
import {
  clientAnalyzeGap,
  clientAnalyzeJD,
  clientEvaluateATS,
  clientGetDashboard,
  clientGetProjectVersions,
  clientGetVersionDetails,
  clientOptimizeResume,
  clientParseResume,
  clientValidateLatex,
  compilePdfWithCloudTexFallback,
  generateTexBlobUrl,
} from "./clientEngine";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_RESUMEFORGE_API_URL || "http://localhost:8000";

let cachedBackendAvailable: boolean | null = null;

async function isBackendAvailable(): Promise<boolean> {
  if (cachedBackendAvailable !== null) return cachedBackendAvailable;

  // On static HTTPS production (e.g. padmapiyush.github.io) without a configured HTTPS API URL,
  // immediately use the browser-native engine so there are zero mixed-content or localhost errors.
  if (
    typeof window !== "undefined" &&
    window.location.hostname !== "localhost" &&
    window.location.hostname !== "127.0.0.1" &&
    !process.env.NEXT_PUBLIC_RESUMEFORGE_API_URL
  ) {
    cachedBackendAvailable = false;
    return false;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 900);
    const res = await fetch(`${API_BASE_URL}/api/health`, {
      signal: controller.signal,
    });
    clearTimeout(timer);
    cachedBackendAvailable = res.ok;
    return res.ok;
  } catch {
    cachedBackendAvailable = false;
    return false;
  }
}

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
      // ignore
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export async function fetchDashboard(): Promise<
  DashboardResponse & { execution_mode: "backend" | "browser" }
> {
  if (await isBackendAvailable()) {
    try {
      const data = await requestJson<DashboardResponse>("/api/dashboard");
      return { ...data, execution_mode: "backend" };
    } catch {
      cachedBackendAvailable = false;
    }
  }
  return { ...clientGetDashboard(), execution_mode: "browser" };
}

export async function uploadFile(file: File): Promise<{
  filename: string;
  source_type: string;
  size_bytes: number;
  content: string;
}> {
  if (await isBackendAvailable()) {
    const form = new FormData();
    form.append("file", file);
    const res = await fetch(`${API_BASE_URL}/api/resume/upload`, {
      method: "POST",
      body: form,
    });
    if (res.ok) return res.json();
  }

  if (file.name.endsWith(".tex") || file.name.endsWith(".txt")) {
    const content = await file.text();
    return {
      filename: file.name,
      source_type: file.name.endsWith(".tex") ? "tex" : "txt",
      size_bytes: file.size,
      content,
    };
  }

  throw new Error(
    "PDF upload extraction requires the FastAPI backend; please paste your LaTeX (.tex) or upload a .tex/.txt file directly."
  );
}

export async function analyzeJD(jdText: string): Promise<JDAnalysisResult> {
  if (await isBackendAvailable()) {
    try {
      return await requestJson<JDAnalysisResult>("/api/jd/analyze", {
        method: "POST",
        body: JSON.stringify({ jd_text: jdText }),
      });
    } catch {
      cachedBackendAvailable = false;
    }
  }
  return clientAnalyzeJD(jdText);
}

export async function parseResume(
  sourceText: string,
  sourceType = "tex"
): Promise<ParsedResume> {
  if (await isBackendAvailable()) {
    try {
      return await requestJson<ParsedResume>("/api/resume/parse", {
        method: "POST",
        body: JSON.stringify({ source_text: sourceText, source_type: sourceType }),
      });
    } catch {
      cachedBackendAvailable = false;
    }
  }
  return clientParseResume(sourceText, sourceType);
}

export async function analyzeGap(
  jdAnalysis: JDAnalysisResult,
  parsedResume: ParsedResume
): Promise<GapAnalysisResult> {
  if (await isBackendAvailable()) {
    try {
      return await requestJson<GapAnalysisResult>("/api/resume/gap-analysis", {
        method: "POST",
        body: JSON.stringify({ jd_analysis: jdAnalysis, parsed_resume: parsedResume }),
      });
    } catch {
      cachedBackendAvailable = false;
    }
  }
  return clientAnalyzeGap(jdAnalysis, parsedResume);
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
  if (await isBackendAvailable()) {
    try {
      return await requestJson<OptimizeResumeResponse>("/api/resume/optimize", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    } catch {
      cachedBackendAvailable = false;
    }
  }
  return clientOptimizeResume(payload);
}

export async function validateLatex(latexSource: string): Promise<LatexValidationResult> {
  if (await isBackendAvailable()) {
    try {
      return await requestJson<LatexValidationResult>("/api/latex/validate", {
        method: "POST",
        body: JSON.stringify({ latex_source: latexSource }),
      });
    } catch {
      cachedBackendAvailable = false;
    }
  }
  return clientValidateLatex(latexSource);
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
  if (await isBackendAvailable()) {
    try {
      return await requestJson("/api/latex/compile", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    } catch {
      cachedBackendAvailable = false;
    }
  }
  const val = clientValidateLatex(payload.latex_source);
  if (!val.is_valid) {
    throw new Error(val.errors.join("; "));
  }
  const { blobUrl, report } = await compilePdfWithCloudTexFallback(payload.latex_source);
  const texUrl = generateTexBlobUrl(payload.latex_source);
  return {
    version_id: payload.version_id || `ver-${Date.now()}`,
    project_id: payload.project_id || `proj-${Date.now()}`,
    pdf_validation: report,
    pdf_download_url: blobUrl,
    latex_download_url: texUrl,
  };
}

export async function evaluateATS(payload: {
  jd_analysis: JDAnalysisResult;
  parsed_resume: ParsedResume;
  latex_source?: string;
}): Promise<ATSEvaluationResult> {
  if (await isBackendAvailable()) {
    try {
      return await requestJson<ATSEvaluationResult>("/api/ats/evaluate", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    } catch {
      cachedBackendAvailable = false;
    }
  }
  return clientEvaluateATS(payload.jd_analysis, payload.parsed_resume);
}

export async function fetchProjectVersions(
  projectId: string
): Promise<ResumeVersionSummary[]> {
  if (await isBackendAvailable()) {
    try {
      return await requestJson<ResumeVersionSummary[]>(`/api/resume/${projectId}/versions`);
    } catch {
      cachedBackendAvailable = false;
    }
  }
  return clientGetProjectVersions(projectId);
}

export async function fetchVersionDetails(identifier: string): Promise<any> {
  if (await isBackendAvailable()) {
    try {
      return await requestJson(`/api/resume/${identifier}`);
    } catch {
      cachedBackendAvailable = false;
    }
  }
  const res = clientGetVersionDetails(identifier);
  if (!res) throw new Error("Saved version not found.");
  return res;
}

export function getDownloadUrl(relativePath: string): string {
  if (relativePath.startsWith("http") || relativePath.startsWith("blob:")) {
    return relativePath;
  }
  return `${API_BASE_URL}${relativePath}`;
}
