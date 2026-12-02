import * as React from "react";
import Head from "next/head";
import Link from "next/link";
import { ArrowLeft, LayoutDashboard, Sparkles, FileCode2 } from "lucide-react";
import { ThemeToggle } from "../components/ThemeToggle";
import { Button } from "../components/ui/Button";
import { Badge } from "../components/ui/Badge";
import { DashboardView } from "../components/resumeforge/DashboardView";
import { InputStage } from "../components/resumeforge/InputStage";
import { AnalysisStage } from "../components/resumeforge/AnalysisStage";
import { ResultsStage } from "../components/resumeforge/ResultsStage";
import {
  ATSEvaluationResult,
  DashboardResponse,
  GapAnalysisResult,
  JDAnalysisResult,
  OptimizeResumeResponse,
  ParsedResume,
  SAMPLE_JD_TEXT,
  SAMPLE_LATEX_RESUME,
} from "../lib/resumeforge/types";
import {
  analyzeGap,
  analyzeJD,
  evaluateATS,
  fetchDashboard,
  fetchVersionDetails,
  optimizeResume,
  parseResume,
} from "../lib/resumeforge/api";

type ViewMode = "dashboard" | "input" | "analysis" | "results";

export default function ResumeForgePage() {
  const [viewMode, setViewMode] = React.useState<ViewMode>("dashboard");
  const [dashboard, setDashboard] = React.useState<DashboardResponse | null>(null);
  const [loadingDash, setLoadingDash] = React.useState(true);
  const [backendOnline, setBackendOnline] = React.useState(true);

  const [jdText, setJdText] = React.useState(SAMPLE_JD_TEXT);
  const [latexSource, setLatexSource] = React.useState(SAMPLE_LATEX_RESUME);
  const [sourceType, setSourceType] = React.useState("tex");

  const [jdAnalysis, setJdAnalysis] = React.useState<JDAnalysisResult | null>(null);
  const [parsedResume, setParsedResume] = React.useState<ParsedResume | null>(null);
  const [gapAnalysis, setGapAnalysis] = React.useState<GapAnalysisResult | null>(null);
  const [atsBefore, setAtsBefore] = React.useState<ATSEvaluationResult | null>(null);
  const [optimizeResult, setOptimizeResult] = React.useState<OptimizeResumeResponse | null>(null);

  const [isAnalyzing, setIsAnalyzing] = React.useState(false);
  const [isOptimizing, setIsOptimizing] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const loadDashboard = React.useCallback(async () => {
    setLoadingDash(true);
    try {
      const data = await fetchDashboard();
      setDashboard(data);
      setBackendOnline(data.execution_mode === "backend");
    } catch {
      setBackendOnline(false);
    } finally {
      setLoadingDash(false);
    }
  }, []);

  React.useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleAnalyze = async () => {
    setIsAnalyzing(true);
    setErrorMsg(null);
    try {
      const [jdRes, resumeRes] = await Promise.all([
        analyzeJD(jdText),
        parseResume(latexSource, sourceType),
      ]);
      const [gapRes, atsRes] = await Promise.all([
        analyzeGap(jdRes, resumeRes),
        evaluateATS({
          jd_analysis: jdRes,
          parsed_resume: resumeRes,
          latex_source: latexSource,
        }),
      ]);
      setJdAnalysis(jdRes);
      setParsedResume(resumeRes);
      setGapAnalysis(gapRes);
      setAtsBefore(atsRes);
      setViewMode("analysis");
    } catch (err: any) {
      setErrorMsg(
        err.message || "Analysis failed. Ensure the FastAPI backend is running on port 8000."
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleOptimize = async () => {
    setIsOptimizing(true);
    setErrorMsg(null);
    try {
      const res = await optimizeResume({
        project_id: optimizeResult?.project_id,
        jd_text: jdText,
        latex_source: latexSource,
        jd_analysis: jdAnalysis || undefined,
        parsed_resume: parsedResume || undefined,
        gap_analysis: gapAnalysis || undefined,
      });
      setOptimizeResult(res);
      setViewMode("results");
      loadDashboard();
    } catch (err: any) {
      setErrorMsg(err.message || "Optimization failed.");
    } finally {
      setIsOptimizing(false);
    }
  };

  const handleOpenVersion = async (versionId: string) => {
    setErrorMsg(null);
    try {
      const details = await fetchVersionDetails(versionId);
      const restored: OptimizeResumeResponse = {
        project_id: details.project_id,
        version_id: details.version_id,
        version_number: details.version_number,
        jd_analysis: details.jd_analysis,
        parsed_resume_before: await parseResume(details.original_latex, "tex"),
        parsed_resume_after: await parseResume(details.optimized_latex, "tex"),
        gap_analysis: details.gap_analysis,
        ats_before: details.ats_before,
        ats_after: details.ats_after,
        optimized_latex: details.optimized_latex,
        original_latex: details.original_latex,
        original_summary: details.original_summary || "",
        improved_summary: details.improved_summary || "",
        bullet_diffs: details.bullet_diffs || [],
        keyword_improvements: details.keyword_improvements || [],
        reorganized_skills: details.reorganized_skills || {},
        modification_history: details.modification_history || [],
        agent_activity: details.agent_activity || [],
        factual_audit: details.factual_audit || {
          passed: true,
          verified_bullets_count: 0,
          flagged_unsupported_claims: [],
          dropped_metrics: [],
          notes: ["Loaded saved version."],
        },
        pdf_validation: details.pdf_validation || {
          compiled: true,
          is_genuine_latex_compile: false,
          compiler_used: details.compiler_used,
          page_count: 1,
          extracted_char_count: details.optimized_latex.length,
          text_integrity_passed: true,
          missing_expected_terms: [],
          ats_parsing_warnings: [],
          template_limitations: [],
          compiler_logs: "Loaded saved version.",
        },
        pdf_download_url: details.pdf_download_url,
        latex_download_url: details.latex_download_url,
        created_at: details.created_at,
      };
      setJdText(details.jd_text);
      setLatexSource(details.original_latex);
      setOptimizeResult(restored);
      setViewMode("results");
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to load saved version.");
    }
  };

  return (
    <>
      <Head>
        <title>ResumeForge AI | ATS Resume Optimization & LaTeX-to-PDF Generator</title>
        <meta
          name="description"
          content="AI-Powered ATS Resume Optimization & LaTeX-to-PDF Generator. Your Experience. Their Requirements. One Optimized Resume."
        />
        <link rel="canonical" href="https://padmapiyush.in/resumeforge" />
        <meta property="og:type" content="website" />
        <meta property="og:url" content="https://padmapiyush.in/resumeforge" />
        <meta property="og:title" content="ResumeForge AI | ATS Resume Optimization & LaTeX-to-PDF Generator" />
        <meta
          property="og:description"
          content="AI-Powered ATS Resume Optimization & LaTeX-to-PDF Generator. Your Experience. Their Requirements. One Optimized Resume."
        />
        <meta property="og:image" content="https://padmapiyush.in/og-image.png" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:url" content="https://padmapiyush.in/resumeforge" />
        <meta name="twitter:title" content="ResumeForge AI | ATS Resume Optimization & LaTeX-to-PDF Generator" />
        <meta
          name="twitter:description"
          content="AI-Powered ATS Resume Optimization & LaTeX-to-PDF Generator. Your Experience. Their Requirements. One Optimized Resume."
        />
        <meta name="twitter:image" content="https://padmapiyush.in/og-image.png" />
      </Head>

      <div className="min-h-screen bg-background text-foreground">
        {/* Minimalist Linear/Raycast-inspired Top Bar */}
        <header className="sticky top-0 z-40 border-b border-border bg-card/90 backdrop-blur-md">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Link href="/">
                <Button variant="ghost" size="sm" className="gap-1.5 text-xs">
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Portfolio</span>
                </Button>
              </Link>
              <div className="h-4 w-px bg-border" />
              <div className="flex items-center gap-2">
                <div className="h-7 w-7 rounded-md bg-accent/15 border border-accent/30 flex items-center justify-center">
                  <FileCode2 className="h-4 w-4 text-accent" />
                </div>
                <span className="font-bold text-sm tracking-tight">ResumeForge AI</span>
                <Badge variant="outline" className="hidden md:inline-flex text-[10px] font-mono">
                  LaTeX → ATS PDF
                </Badge>
              </div>
            </div>

            {/* Workflow Stepper */}
            <div className="hidden md:flex items-center gap-1.5 text-xs font-mono">
              <button
                onClick={() => setViewMode("dashboard")}
                className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer flex items-center gap-1.5 ${
                  viewMode === "dashboard"
                    ? "bg-secondary text-foreground font-bold"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <LayoutDashboard className="h-3.5 w-3.5" />
                <span>Dashboard</span>
              </button>
              <span className="text-border">/</span>
              <button
                onClick={() => setViewMode("input")}
                className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                  viewMode === "input"
                    ? "bg-secondary text-foreground font-bold"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                1. Input
              </button>
              <span className="text-border">/</span>
              <button
                disabled={!jdAnalysis}
                onClick={() => jdAnalysis && setViewMode("analysis")}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  viewMode === "analysis"
                    ? "bg-secondary text-foreground font-bold"
                    : jdAnalysis
                    ? "text-muted-foreground hover:text-foreground cursor-pointer"
                    : "text-muted-foreground/40 cursor-not-allowed"
                }`}
              >
                2. Analysis
              </button>
              <span className="text-border">/</span>
              <button
                disabled={!optimizeResult}
                onClick={() => optimizeResult && setViewMode("results")}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  viewMode === "results"
                    ? "bg-secondary text-foreground font-bold"
                    : optimizeResult
                    ? "text-muted-foreground hover:text-foreground cursor-pointer"
                    : "text-muted-foreground/40 cursor-not-allowed"
                }`}
              >
                3. Results
              </button>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setViewMode("input")}
                className="text-xs gap-1.5"
              >
                <Sparkles className="h-3.5 w-3.5 text-accent" />
                <span className="hidden sm:inline">Optimize</span>
              </Button>
              <ThemeToggle className="h-8 w-8" />
            </div>
          </div>
        </header>

        {/* Main Workspace Container */}
        <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
          {errorMsg && (
            <div className="mb-6 p-4 rounded-lg border border-destructive/40 bg-destructive/10 text-xs text-destructive flex items-center justify-between gap-2">
              <span>{errorMsg}</span>
              <button
                onClick={() => setErrorMsg(null)}
                className="underline font-mono shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {viewMode === "dashboard" && (
            <DashboardView
              dashboard={dashboard}
              loading={loadingDash}
              backendOnline={backendOnline}
              onNewOptimization={() => setViewMode("input")}
              onOpenVersion={handleOpenVersion}
            />
          )}

          {viewMode === "input" && (
            <InputStage
              jdText={jdText}
              setJdText={setJdText}
              latexSource={latexSource}
              setLatexSource={setLatexSource}
              sourceType={sourceType}
              setSourceType={setSourceType}
              isAnalyzing={isAnalyzing}
              onAnalyze={handleAnalyze}
            />
          )}

          {viewMode === "analysis" && jdAnalysis && parsedResume && gapAnalysis && atsBefore && (
            <AnalysisStage
              jdAnalysis={jdAnalysis}
              parsedResume={parsedResume}
              gapAnalysis={gapAnalysis}
              atsBefore={atsBefore}
              isOptimizing={isOptimizing}
              onBack={() => setViewMode("input")}
              onOptimize={handleOptimize}
            />
          )}

          {viewMode === "results" && optimizeResult && (
            <ResultsStage
              result={optimizeResult}
              onSelectVersion={handleOpenVersion}
              onBackToInput={() => setViewMode("input")}
            />
          )}
        </main>
      </div>
    </>
  );
}
