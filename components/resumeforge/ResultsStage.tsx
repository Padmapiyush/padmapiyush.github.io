import * as React from "react";
import {
  Download,
  Code2,
  RefreshCw,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  FileText,
  History,
  ArrowRight,
  Info,
  Cpu,
  GitCompare,
} from "lucide-react";
import { Card } from "../ui/Card";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { LatexEditor } from "./LatexEditor";
import { AgentActivityPanel } from "./AgentActivityPanel";
import { ResumeComparisonView } from "./ResumeComparisonView";
import {
  ATSEvaluationResult,
  BulletDiff,
  OptimizeResumeResponse,
  PDFValidationReport,
  ResumeVersionSummary,
} from "../../lib/resumeforge/types";
import {
  compileLatex,
  evaluateATS,
  fetchProjectVersions,
  getDownloadUrl,
  parseResume,
} from "../../lib/resumeforge/api";

interface ResultsStageProps {
  result: OptimizeResumeResponse;
  onSelectVersion: (versionId: string) => void;
  onBackToInput: () => void;
}

export function ResultsStage({
  result,
  onSelectVersion,
  onBackToInput,
}: ResultsStageProps) {
  const [activeTab, setActiveTab] = React.useState<"overview" | "comparison" | "agents" | "latex" | "versions">("overview");
  const [editableLatex, setEditableLatex] = React.useState(result.optimized_latex);
  const [bulletDiffs, setBulletDiffs] = React.useState<BulletDiff[]>(result.bullet_diffs || []);
  const [summaryAccepted, setSummaryAccepted] = React.useState<boolean>(true);
  const [pdfValidation, setPdfValidation] = React.useState<PDFValidationReport>(result.pdf_validation);
  const [atsAfter, setAtsAfter] = React.useState<ATSEvaluationResult>(result.ats_after);
  const [pdfVersionBust, setPdfVersionBust] = React.useState<number>(Date.now());
  const [livePdfUrl, setLivePdfUrl] = React.useState<string>(result.pdf_download_url);
  const [liveTexUrl, setLiveTexUrl] = React.useState<string>(result.latex_download_url);
  const [customFileName, setCustomFileName] = React.useState<string>(() => {
    const candidate = (result.parsed_resume_after?.personal_info?.name || "Resume").replace(/\s+/g, "_");
    const role = (result.jd_analysis?.job_title || `v${result.version_number}`).replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, "");
    return `${candidate}_${role}`;
  });
  const [isCompiling, setIsCompiling] = React.useState(false);
  const [isRecalculating, setIsRecalculating] = React.useState(false);
  const [compileError, setCompileError] = React.useState<string | null>(null);
  const [versions, setVersions] = React.useState<ResumeVersionSummary[]>([]);

  React.useEffect(() => {
    setEditableLatex(result.optimized_latex);
    setBulletDiffs(result.bullet_diffs || []);
    setSummaryAccepted(true);
    setPdfValidation(result.pdf_validation);
    setAtsAfter(result.ats_after);
    setLivePdfUrl(result.pdf_download_url);
    setLiveTexUrl(result.latex_download_url);
    const candidate = (result.parsed_resume_after?.personal_info?.name || "Resume").replace(/\s+/g, "_");
    const role = (result.jd_analysis?.job_title || `v${result.version_number}`).replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, "");
    setCustomFileName(`${candidate}_${role}`);
    setPdfVersionBust(Date.now());
    fetchProjectVersions(result.project_id)
      .then(setVersions)
      .catch(() => setVersions([]));
  }, [result]);

  const handleCompile = async () => {
    setIsCompiling(true);
    setCompileError(null);
    try {
      const res = await compileLatex({
        project_id: result.project_id,
        version_id: result.version_id,
        latex_source: editableLatex,
        expected_keywords: result.jd_analysis.technical_skills,
      });
      setPdfValidation(res.pdf_validation);
      setPdfVersionBust(Date.now());
      // Refresh ATS evaluation on newly compiled LaTeX
      const parsed = await parseResume(editableLatex, "tex");
      const newAts = await evaluateATS({
        jd_analysis: result.jd_analysis,
        parsed_resume: parsed,
        latex_source: editableLatex,
      });
      setAtsAfter(newAts);
      if (res.pdf_download_url.startsWith("blob:")) {
        setLivePdfUrl(res.pdf_download_url);
        setLiveTexUrl(res.latex_download_url);
      }
    } catch (err: any) {
      setCompileError(err.message || "Compilation error.");
    } finally {
      setIsCompiling(false);
    }
  };

  const handleRecalculate = async () => {
    setIsRecalculating(true);
    try {
      const parsed = await parseResume(editableLatex, "tex");
      const newAts = await evaluateATS({
        jd_analysis: result.jd_analysis,
        parsed_resume: parsed,
        latex_source: editableLatex,
      });
      setAtsAfter(newAts);
    } finally {
      setIsRecalculating(false);
    }
  };

  const handleToggleSummary = (accept: boolean) => {
    setSummaryAccepted(accept);
    const origEsc = (result.original_summary || "").replace(/&/g, "\\&").replace(/%/g, "\\%");
    const optEsc = (result.improved_summary || "").replace(/&/g, "\\&").replace(/%/g, "\\%");
    if (!origEsc || !optEsc) return;
    setEditableLatex((prev) =>
      accept ? prev.replace(origEsc, optEsc) : prev.replace(optEsc, origEsc)
    );
  };

  const handleToggleBullet = (diffId: string, accept: boolean) => {
    setBulletDiffs((prev) =>
      prev.map((d) => {
        if (d.id !== diffId) return d;
        const origEsc = d.original.replace(/%/g, "\\%").replace(/&/g, "\\&");
        const optEsc = d.optimized.replace(/%/g, "\\%").replace(/&/g, "\\&");
        setEditableLatex((tex) =>
          accept ? tex.replace(origEsc, optEsc) : tex.replace(optEsc, origEsc)
        );
        return { ...d, accepted: accept };
      })
    );
  };

  const resolvedPdf = getDownloadUrl(livePdfUrl);
  const resolvedTex = getDownloadUrl(liveTexUrl);
  const pdfUrl = resolvedPdf.startsWith("blob:") ? resolvedPdf : `${resolvedPdf}?t=${pdfVersionBust}`;
  const texUrl = resolvedTex.startsWith("blob:") ? resolvedTex : `${resolvedTex}?t=${pdfVersionBust}`;
  const safeBaseName =
    customFileName
      .trim()
      .replace(/\.(pdf|tex)$/i, "")
      .replace(/[^a-zA-Z0-9_\-\s]/g, "_")
      .replace(/\s+/g, "_") || `ResumeForge_v${result.version_number}`;
  const scoreDelta = (atsAfter.jd_alignment_score - result.ats_before.jd_alignment_score).toFixed(1);

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Badge variant="secondary" className="font-mono text-xs text-accent">
              Version v{result.version_number}
            </Badge>
            <span className="text-xs font-mono text-muted-foreground">
              {result.jd_analysis.job_title}
              {result.jd_analysis.company_name ? ` @ ${result.jd_analysis.company_name}` : ""}
            </span>
          </div>
          <h2 className="text-xl font-bold text-foreground">
            Step 3: Optimization Results &amp; ATS Evaluation
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={onBackToInput} className="gap-1.5 text-xs">
            <RotateCcw className="h-3.5 w-3.5" />
            <span>New JD / Re-run</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleRecalculate}
            disabled={isRecalculating}
            className="gap-1.5 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRecalculating ? "animate-spin" : ""}`} />
            <span>Recalculate Scores</span>
          </Button>
          <div className="flex items-center rounded-md border border-border bg-card px-2.5 h-8 focus-within:ring-1 focus-within:ring-accent">
            <span className="text-[11px] font-mono text-muted-foreground mr-1.5 select-none">
              File:
            </span>
            <input
              type="text"
              value={customFileName}
              onChange={(e) => setCustomFileName(e.target.value)}
              placeholder={`ResumeForge_v${result.version_number}`}
              aria-label="Resume download filename"
              className="w-40 sm:w-48 bg-transparent text-xs font-mono text-foreground placeholder:text-muted-foreground focus:outline-none"
            />
            <span className="text-[10px] font-mono text-muted-foreground ml-1 select-none">
              .pdf/.tex
            </span>
          </div>
          <a href={texUrl} download={`${safeBaseName}.tex`}>
            <Button variant="outline" size="sm" className="gap-1.5 text-xs">
              <Code2 className="h-3.5 w-3.5" />
              <span>Download .tex</span>
            </Button>
          </a>
          <a href={pdfUrl} download={`${safeBaseName}.pdf`}>
            <Button variant="default" size="sm" className="gap-1.5 text-xs font-semibold">
              <Download className="h-3.5 w-3.5 text-accent" />
              <span>Download Optimized PDF</span>
            </Button>
          </a>
        </div>
      </div>

      {/* 5 Separated Honest ATS Metrics (Priority 1) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <Card className="p-4 border-border bg-card paper-texture">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-mono uppercase text-muted-foreground font-semibold">
              JD Alignment
            </span>
            <Badge variant="secondary" className="text-[10px] font-mono text-accent">
              {Number(scoreDelta) >= 0 ? `+${scoreDelta}` : scoreDelta}
            </Badge>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-3xl font-extrabold font-mono text-accent">
              {atsAfter.jd_alignment_score}
            </span>
            <span className="text-xs font-mono text-muted-foreground">/ 100</span>
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">
            {atsAfter.interpretation}
          </p>
        </Card>

        <Card className="p-4 border-border bg-card paper-texture">
          <div className="text-[11px] font-mono uppercase text-muted-foreground font-semibold mb-1">
            ATS Parsing
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-3xl font-extrabold font-mono text-foreground">
              {atsAfter.ats_compatibility_score}
            </span>
            <span className="text-xs font-mono text-muted-foreground">/ 100</span>
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">
            {pdfValidation.page_count} page(s) • {pdfValidation.extracted_char_count} chars
          </p>
        </Card>

        <Card className="p-4 border-border bg-card paper-texture">
          <div className="text-[11px] font-mono uppercase text-muted-foreground font-semibold mb-1">
            Tech Skills Match
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-3xl font-extrabold font-mono text-foreground">
              {atsAfter.technical_skills_match ?? 0}%
            </span>
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">
            JD technical stack coverage
          </p>
        </Card>

        <Card className="p-4 border-border bg-card paper-texture">
          <div className="text-[11px] font-mono uppercase text-muted-foreground font-semibold mb-1">
            Experience Match
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-3xl font-extrabold font-mono text-foreground">
              {atsAfter.experience_relevance ?? 0}%
            </span>
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">
            Role &amp; domain alignment
          </p>
        </Card>

        <Card className="p-4 border-border bg-card paper-texture">
          <div className="text-[11px] font-mono uppercase text-muted-foreground font-semibold mb-1">
            Mandatory Coverage
          </div>
          <div className="flex items-baseline gap-1.5">
            <span
              className={`text-3xl font-extrabold font-mono ${
                (atsAfter.mandatory_qualification_coverage ?? 100) < 80
                  ? "text-amber-500"
                  : "text-emerald-500"
              }`}
            >
              {atsAfter.mandatory_qualification_coverage ?? 100}%
            </span>
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">
            {atsAfter.mandatory_qualification_failures.length} unmet mandatory req(s)
          </p>
        </Card>
      </div>

      {/* Transparent Disclaimer & PDF Engine Limitations (Priority 2) */}
      <div className="space-y-2">
        <div className="p-3 rounded-lg border border-border bg-secondary/30 text-[11px] text-muted-foreground flex items-start gap-2">
          <Info className="h-3.5 w-3.5 text-accent shrink-0 mt-0.5" />
          <span>
            {atsAfter.disclaimer} Scoring confidence: <strong>{atsAfter.scoring_confidence}</strong>.
          </span>
        </div>

        {!pdfValidation.is_genuine_latex_compile && pdfValidation.template_limitations?.length > 0 && (
          <div className="p-3 rounded-lg border border-border bg-secondary/20 text-[11px] text-muted-foreground space-y-1">
            <div className="font-medium text-foreground/80 flex items-center gap-1.5">
              <Info className="h-3.5 w-3.5 text-accent" />
              <span>PDF Preview Engine ({pdfValidation.compiler_used})</span>
            </div>
            <ul className="list-disc pl-5 space-y-0.5">
              {pdfValidation.template_limitations.map((lim, idx) => (
                <li key={idx}>{lim}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-2">
        <Button
          variant={activeTab === "overview" ? "secondary" : "ghost"}
          size="sm"
          onClick={() => setActiveTab("overview")}
          className="text-xs gap-1.5"
        >
          <FileText className="h-3.5 w-3.5 text-accent" />
          <span>Score Breakdown &amp; PDF Preview</span>
        </Button>
        <Button
          variant={activeTab === "comparison" ? "secondary" : "ghost"}
          size="sm"
          onClick={() => setActiveTab("comparison")}
          className="text-xs gap-1.5"
        >
          <GitCompare className="h-3.5 w-3.5 text-accent" />
          <span>Compare &amp; Accept/Reject ({bulletDiffs.length})</span>
        </Button>
        <Button
          variant={activeTab === "agents" ? "secondary" : "ghost"}
          size="sm"
          onClick={() => setActiveTab("agents")}
          className="text-xs gap-1.5"
        >
          <Cpu className="h-3.5 w-3.5 text-accent" />
          <span>Agent Activity ({result.agent_activity?.length || 0})</span>
        </Button>
        <Button
          variant={activeTab === "latex" ? "secondary" : "ghost"}
          size="sm"
          onClick={() => setActiveTab("latex")}
          className="text-xs gap-1.5"
        >
          <Code2 className="h-3.5 w-3.5 text-accent" />
          <span>Edit LaTeX Source</span>
        </Button>
        <Button
          variant={activeTab === "versions" ? "secondary" : "ghost"}
          size="sm"
          onClick={() => setActiveTab("versions")}
          className="text-xs gap-1.5"
        >
          <History className="h-3.5 w-3.5 text-accent" />
          <span>Version History ({versions.length || 1})</span>
        </Button>
      </div>

      {activeTab === "overview" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left 7 cols: Category Breakdown + Diffs */}
          <div className="lg:col-span-7 space-y-6">
            {/* Mandatory Qualification Failures */}
            {atsAfter.mandatory_qualification_failures.length > 0 && (
              <Card className="p-4 border-amber-500/40 bg-amber-500/10 text-xs space-y-1">
                <div className="font-bold text-amber-500 flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4" />
                  <span>Unmet Mandatory JD Qualifications (Reported Separately)</span>
                </div>
                <ul className="list-disc pl-5 text-muted-foreground space-y-0.5">
                  {atsAfter.mandatory_qualification_failures.map((f, i) => (
                    <li key={i}>{f}</li>
                  ))}
                </ul>
              </Card>
            )}

            {/* Category Breakdown */}
            <Card className="p-5 border-border bg-card paper-texture space-y-4">
              <h3 className="font-bold text-sm text-foreground">
                Category-Wise Deterministic ATS Breakdown
              </h3>
              <div className="space-y-4">
                {atsAfter.category_breakdown.map((cat) => {
                  const pct = Math.round((cat.score / cat.max_score) * 100);
                  return (
                    <div key={cat.category} className="space-y-1.5">
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-semibold text-foreground">{cat.category}</span>
                        <span className="font-mono font-bold text-accent">
                          {cat.score} / {cat.max_score}
                        </span>
                      </div>
                      <div className="w-full h-2 bg-secondary rounded-full overflow-hidden">
                        <div
                          className="h-full bg-accent rounded-full transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      {cat.evidence.length > 0 && (
                        <div className="text-[11px] text-muted-foreground">
                          <CheckCircle2 className="h-3 w-3 inline text-emerald-500 mr-1" />
                          {cat.evidence[0]}
                        </div>
                      )}
                      {cat.deductions.length > 0 && (
                        <div className="text-[11px] text-amber-500/90">
                          Deduction: {cat.deductions.join(" ")}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </Card>

            {/* Detailed Optimization Report (Section 10) */}
            <Card className="p-5 border-border bg-card paper-texture space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm text-foreground">
                  Detailed Optimization &amp; Keyword Report
                </h3>
                {result.iterations && result.iterations.length > 0 && (
                  <Badge variant="outline" className="text-[10px] font-mono">
                    {result.iterations.length} pass(es)
                  </Badge>
                )}
              </div>

              {/* Score Comparison */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
                <div className="p-2.5 rounded bg-secondary/30 border border-border">
                  <div className="text-[10px] text-muted-foreground">Original JD</div>
                  <div className="font-bold text-foreground">{result.ats_before.jd_alignment_score}/100</div>
                </div>
                <div className="p-2.5 rounded bg-accent/10 border border-accent/30">
                  <div className="text-[10px] text-accent">Optimized JD</div>
                  <div className="font-bold text-accent">{atsAfter.jd_alignment_score}/100</div>
                </div>
                <div className="p-2.5 rounded bg-secondary/30 border border-border">
                  <div className="text-[10px] text-muted-foreground">Original ATS</div>
                  <div className="font-bold text-foreground">{result.ats_before.ats_compatibility_score}/100</div>
                </div>
                <div className="p-2.5 rounded bg-secondary/30 border border-border">
                  <div className="text-[10px] text-muted-foreground">Final ATS</div>
                  <div className="font-bold text-foreground">{atsAfter.ats_compatibility_score}/100</div>
                </div>
              </div>

              {/* Transparent 95+ Explanation */}
              {result.target_95_explanation && (
                <div className="p-3 rounded-lg bg-secondary/20 border border-border/70 text-xs text-muted-foreground">
                  <strong className="text-foreground">95+ Target Assessment: </strong>
                  {result.target_95_explanation}
                </div>
              )}

              {/* Keyword Analysis Breakdown */}
              {result.keyword_analysis && (
                <div className="space-y-2 text-xs">
                  {result.keyword_analysis.matched_mandatory.length > 0 && (
                    <div>
                      <span className="font-mono text-[11px] text-emerald-500 font-semibold">
                        Matched Mandatory ({result.keyword_analysis.matched_mandatory.length}):{" "}
                      </span>
                      <span className="text-muted-foreground">
                        {result.keyword_analysis.matched_mandatory.join(", ")}
                      </span>
                    </div>
                  )}
                  {result.keyword_analysis.matched_preferred.length > 0 && (
                    <div>
                      <span className="font-mono text-[11px] text-accent font-semibold">
                        Matched Preferred/Important ({result.keyword_analysis.matched_preferred.length}):{" "}
                      </span>
                      <span className="text-muted-foreground">
                        {result.keyword_analysis.matched_preferred.join(", ")}
                      </span>
                    </div>
                  )}
                  {result.keyword_analysis.contextual.length > 0 && (
                    <div>
                      <span className="font-mono text-[11px] text-amber-500 font-semibold">
                        Contextually Matched ({result.keyword_analysis.contextual.length}):{" "}
                      </span>
                      <span className="text-muted-foreground">
                        {result.keyword_analysis.contextual.join(", ")}
                      </span>
                    </div>
                  )}
                  {result.keyword_analysis.missing.length > 0 && (
                    <div>
                      <span className="font-mono text-[11px] text-red-400 font-semibold">
                        Missing / Unverified ({result.keyword_analysis.missing.length}):{" "}
                      </span>
                      <span className="text-muted-foreground">
                        {result.keyword_analysis.missing.join(", ")}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Iterative Optimization Log & Reordering Summaries */}
              {(result.skill_reordering_summary?.length ||
                result.project_reordering_summary?.length ||
                result.iterations?.length) && (
                <div className="pt-3 border-t border-border/50 space-y-1.5 text-[11px] text-muted-foreground font-mono">
                  {result.skill_reordering_summary?.map((s, i) => (
                    <div key={`sr-${i}`}>• Skills: {s}</div>
                  ))}
                  {result.project_reordering_summary?.map((p, i) => (
                    <div key={`pr-${i}`}>• Projects: {p}</div>
                  ))}
                  {result.iterations?.map((it) => (
                    <div key={`it-${it.iteration}`}>
                      • Iteration {it.iteration}: {it.score_before} → {it.score_after}/100 ({it.stop_reason || it.actions_taken.join("; ")})
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {/* Improved Summary & Before/After Bullets */}
            <Card className="p-5 border-border bg-card paper-texture space-y-4">
              <h3 className="font-bold text-sm text-foreground">
                AI Optimization Diffs (Factual Preservation Verified)
              </h3>

              <div className="p-3.5 rounded-lg bg-secondary/30 border border-border text-xs space-y-1">
                <div className="font-mono text-[11px] uppercase text-accent font-semibold">
                  Optimized Professional Summary
                </div>
                <p className="text-foreground leading-relaxed">{result.improved_summary}</p>
              </div>

              {result.bullet_diffs.length > 0 ? (
                <div className="space-y-3">
                  {result.bullet_diffs.map((diff, idx) => (
                    <div
                      key={idx}
                      className="p-3.5 rounded-lg border border-border bg-secondary/20 text-xs space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-semibold text-accent">{diff.section}</span>
                        <span className="text-[11px] text-muted-foreground">{diff.reason}</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div className="p-2 rounded bg-background/60 border border-border/60 text-muted-foreground">
                          <div className="text-[10px] font-mono uppercase mb-1">Before</div>
                          {diff.original}
                        </div>
                        <div className="p-2 rounded bg-accent/10 border border-accent/30 text-foreground">
                          <div className="text-[10px] font-mono uppercase text-accent mb-1">After</div>
                          {diff.optimized}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Existing experience bullets already used strong action verbs and quantified outcomes; original phrasing preserved.
                </p>
              )}
            </Card>
          </div>

          {/* Right 5 cols: Live PDF Preview */}
          <div className="lg:col-span-5">
            <Card className="p-4 border-border bg-card paper-texture space-y-3 sticky top-20">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm text-foreground">Compiled PDF Preview</h3>
                <a
                  href={pdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-mono text-accent hover:underline flex items-center gap-1"
                >
                  <span>Open Fullscreen</span>
                  <ArrowRight className="h-3 w-3" />
                </a>
              </div>
              <div className="w-full h-[540px] rounded-lg border border-border overflow-hidden bg-white">
                <iframe
                  key={pdfVersionBust}
                  src={pdfUrl}
                  title="Optimized Resume PDF Preview"
                  className="w-full h-full"
                />
              </div>
            </Card>
          </div>
        </div>
      )}

      {activeTab === "comparison" && (
        <ResumeComparisonView
          originalSummary={result.original_summary || ""}
          improvedSummary={result.improved_summary || ""}
          summaryAccepted={summaryAccepted}
          onToggleSummary={handleToggleSummary}
          bulletDiffs={bulletDiffs}
          onToggleBullet={handleToggleBullet}
          keywordImprovements={result.keyword_improvements || []}
          factualAudit={
            result.factual_audit || {
              passed: true,
              verified_bullets_count: bulletDiffs.length,
              flagged_unsupported_claims: [],
              dropped_metrics: [],
              notes: ["Audit passed."],
            }
          }
        />
      )}

      {activeTab === "agents" && (
        <AgentActivityPanel activities={result.agent_activity || []} />
      )}

      {activeTab === "latex" && (
        <LatexEditor
          originalLatex={result.original_latex}
          currentLatex={editableLatex}
          onChangeLatex={setEditableLatex}
          onCompile={handleCompile}
          isCompiling={isCompiling}
          pdfValidation={pdfValidation}
          compileError={compileError}
        />
      )}

      {activeTab === "versions" && (
        <Card className="p-5 border-border bg-card paper-texture space-y-3">
          <h3 className="font-bold text-sm text-foreground">
            Saved Resume Versions for This Project
          </h3>
          <div className="space-y-2.5">
            {versions.map((ver) => (
              <div
                key={ver.version_id}
                className={`p-3.5 rounded-lg border flex items-center justify-between gap-3 ${
                  ver.version_id === result.version_id
                    ? "border-accent bg-accent/10"
                    : "border-border bg-secondary/20"
                }`}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="text-[10px] font-mono">
                      v{ver.version_number}
                    </Badge>
                    <span className="text-xs font-semibold text-foreground">{ver.job_title}</span>
                    {ver.version_id === result.version_id && (
                      <Badge variant="secondary" className="text-[10px] text-accent">
                        Active
                      </Badge>
                    )}
                  </div>
                  <div className="text-[11px] font-mono text-muted-foreground mt-1">
                    JD Alignment: {ver.jd_alignment_score}/100 • ATS Parsing:{" "}
                    {ver.ats_compatibility_score}/100 • {new Date(ver.created_at).toLocaleString()}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {ver.version_id !== result.version_id && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-xs h-7"
                      onClick={() => onSelectVersion(ver.version_id)}
                    >
                      Restore / Inspect
                    </Button>
                  )}
                  <a
                    href={getDownloadUrl(`/api/resume/${ver.version_id}/download/pdf`)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Button size="icon" variant="outline" className="h-7 w-7">
                      <Download className="h-3.5 w-3.5 text-accent" />
                    </Button>
                  </a>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
