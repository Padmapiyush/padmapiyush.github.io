import * as React from "react";
import {
  FileText,
  Plus,
  History,
  Download,
  Code2,
  Settings,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  BarChart3,
  FolderOpen,
  TrendingUp,
  GitCompare,
} from "lucide-react";
import { Card } from "../ui/Card";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { AgentActivityPanel } from "./AgentActivityPanel";
import { DashboardResponse } from "../../lib/resumeforge/types";
import { getDownloadUrl, fetchVersionDetails } from "../../lib/resumeforge/api";
import {
  BYOKConfig,
  BYOKProvider,
  DEFAULT_BYOK_MODELS,
  loadBYOKConfig,
  saveBYOKConfig,
} from "../../lib/resumeforge/semanticEngine";

interface DashboardViewProps {
  dashboard: DashboardResponse | null;
  loading: boolean;
  backendOnline: boolean;
  onNewOptimization: () => void;
  onOpenVersion: (versionId: string) => void;
}

export function DashboardView({
  dashboard,
  loading,
  backendOnline,
  onNewOptimization,
  onOpenVersion,
}: DashboardViewProps) {
  const [showSettings, setShowSettings] = React.useState(false);
  const [byok, setByok] = React.useState<BYOKConfig>({
    provider: "none",
    apiKey: "",
    model: "semantic-local",
  });
  const [byokSaved, setByokSaved] = React.useState(false);

  React.useEffect(() => {
    setByok(loadBYOKConfig());
  }, []);

  const handleSaveByok = () => {
    saveBYOKConfig(byok);
    setByokSaved(true);
    setTimeout(() => setByokSaved(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Top Action Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-xl border border-border bg-card paper-texture shadow-sm">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-mono text-accent font-semibold mb-1.5">
            <Sparkles className="h-3.5 w-3.5" />
            <span>YOUR EXPERIENCE. THEIR REQUIREMENTS. ONE OPTIMIZED RESUME.</span>
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-foreground">
            ResumeForge AI Workspace
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            Convert an existing LaTeX resume into a job-specific, ATS-compatible PDF while preserving your original layout and factual integrity.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="outline"
            size="default"
            onClick={() => setShowSettings(!showSettings)}
            className="gap-1.5 text-xs font-mono"
          >
            <Settings className="h-3.5 w-3.5" />
            <span>AI &amp; Compiler</span>
          </Button>
          <Button
            variant="default"
            size="default"
            onClick={onNewOptimization}
            className="gap-2 font-semibold"
          >
            <Plus className="h-4 w-4" />
            <span>New Optimization</span>
          </Button>
        </div>
      </div>

      {/* Execution Mode Status (Honest Browser-Native vs FastAPI Backend) */}
      {!loading && (
        <div className="px-4 py-2.5 rounded-lg border border-border bg-secondary/30 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
            <span className="text-foreground font-medium">
              {backendOnline
                ? "FastAPI + XeLaTeX Backend Connected"
                : "Browser-Native Mode (jsPDF Approximation)"}
            </span>
            <span className="hidden sm:inline text-muted-foreground">
              — {backendOnline
                ? "Server-side AI, SQLite persistence, and LaTeX compilation ready."
                : "Deterministic ATS scoring, semantic ranking & jsPDF preview in browser; connect FastAPI + XeLaTeX for genuine TeX compilation."}
            </span>
          </div>
          <Badge variant="outline" className="text-[10px] font-mono shrink-0">
            {backendOnline ? "API + TeX" : "Browser Mode"}
          </Badge>
        </div>
      )}

      {/* Failed Compilation Notifications (Priority 6) */}
      {dashboard?.recent_versions.some((v) => v.pdf_compiled === false) && (
        <div className="p-3.5 rounded-lg border border-destructive/40 bg-destructive/10 text-xs flex items-start gap-2.5">
          <AlertTriangle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold text-destructive">Failed PDF Compilation Detected</div>
            <p className="text-muted-foreground">
              One or more recent versions failed PDF validation. Inspect the version to review LaTeX syntax or compiler logs.
            </p>
          </div>
        </div>
      )}

      {/* AI Provider & Compiler Configuration Panel */}
      {showSettings && (
        <Card className="p-5 border-border bg-card paper-texture space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold font-mono uppercase tracking-wider text-accent">
              AI Optimizer &amp; BYOK Configuration
            </h3>
            <Badge variant="outline" className="text-[10px] font-mono">
              Session-Only Key Storage (Never Persisted to Server)
            </Badge>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-secondary/40 border border-border">
              <div className="text-muted-foreground font-mono mb-1">Active Optimization Engine</div>
              <div className="font-bold text-foreground flex items-center gap-1.5">
                {byok.provider !== "none" && byok.apiKey ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                    <span>
                      BYOK: {byok.provider.toUpperCase()} ({byok.model})
                    </span>
                  </>
                ) : dashboard?.ai_provider_configured ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                    <span>
                      {dashboard.active_provider.toUpperCase()} ({dashboard.active_model})
                    </span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5 text-accent" />
                    <span>Custom Semantic + Ontology Engine</span>
                  </>
                )}
              </div>
              <p className="text-[11px] text-muted-foreground mt-1">
                Ranks skills, bullets &amp; projects by JD cosine similarity; upgrade with an optional BYOK key below.
              </p>
            </div>

            <div className="p-3 rounded-lg bg-secondary/40 border border-border">
              <div className="text-muted-foreground font-mono mb-1">PDF Compilation Engine</div>
              <div className="font-bold text-foreground">
                {dashboard?.latex_compiler_available || "Checking..."}
              </div>
              <p className="text-[11px] text-muted-foreground mt-1">
                Uses Jake Gutierrez LaTeX proportions in browser or <code>xelatex</code> in Docker.
              </p>
            </div>

            <div className="p-3 rounded-lg bg-secondary/40 border border-border">
              <div className="text-muted-foreground font-mono mb-1">Anti-Hallucination Guardrail</div>
              <div className="font-bold text-foreground">Metric &amp; Fact Verification</div>
              <p className="text-[11px] text-muted-foreground mt-1">
                Rejects any rewrite that drops numbers (e.g. 95%) or injects missing skills.
              </p>
            </div>
          </div>

          {/* BYOK Form */}
          <div className="pt-3 border-t border-border/60 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end text-xs">
            <div className="sm:col-span-3 space-y-1">
              <label className="text-[11px] font-mono text-muted-foreground">LLM Provider (BYOK)</label>
              <select
                value={byok.provider}
                onChange={(e) => {
                  const p = e.target.value as BYOKProvider;
                  setByok({ ...byok, provider: p, model: DEFAULT_BYOK_MODELS[p] });
                }}
                className="w-full h-8 rounded-md border border-border bg-background px-2.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-accent"
              >
                <option value="none">None (Semantic Engine Only)</option>
                <option value="openai">OpenAI (ChatGPT)</option>
                <option value="gemini">Google Gemini</option>
                <option value="groq">Groq (Llama 3.3)</option>
              </select>
            </div>

            <div className="sm:col-span-3 space-y-1">
              <label className="text-[11px] font-mono text-muted-foreground">Model</label>
              <input
                type="text"
                value={byok.model}
                disabled={byok.provider === "none"}
                onChange={(e) => setByok({ ...byok, model: e.target.value })}
                className="w-full h-8 rounded-md border border-border bg-background px-2.5 text-xs font-mono text-foreground disabled:opacity-50 focus:outline-none focus:ring-1 focus:ring-accent"
              />
            </div>

            <div className="sm:col-span-4 space-y-1">
              <label className="text-[11px] font-mono text-muted-foreground">API Key (Session Only)</label>
              <input
                type="password"
                value={byok.apiKey}
                disabled={byok.provider === "none"}
                onChange={(e) => setByok({ ...byok, apiKey: e.target.value })}
                placeholder={byok.provider === "none" ? "No key needed" : "Paste your API key..."}
                className="w-full h-8 rounded-md border border-border bg-background px-2.5 text-xs font-mono text-foreground disabled:opacity-50 focus:outline-none focus:ring-1 focus:ring-accent"
              />
            </div>

            <div className="sm:col-span-2">
              <Button
                variant="default"
                size="sm"
                onClick={handleSaveByok}
                className="w-full h-8 text-xs font-semibold"
              >
                {byokSaved ? "Saved!" : "Apply"}
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-5 border-border bg-card paper-texture">
          <div className="flex items-center justify-between text-xs font-mono text-muted-foreground mb-1">
            <span>TOTAL RESUMES OPTIMIZED</span>
            <FileText className="h-4 w-4 text-accent" />
          </div>
          <div className="text-3xl font-extrabold font-mono text-foreground">
            {dashboard?.total_resumes_optimized ?? 0}
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Saved versions with full LaTeX &amp; PDF artifacts
          </p>
        </Card>

        <Card className="p-5 border-border bg-card paper-texture">
          <div className="flex items-center justify-between text-xs font-mono text-muted-foreground mb-1">
            <span>AVERAGE JD ALIGNMENT</span>
            <BarChart3 className="h-4 w-4 text-accent" />
          </div>
          <div className="text-3xl font-extrabold font-mono text-accent">
            {dashboard?.average_jd_score ? `${dashboard.average_jd_score}/100` : "—"}
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Target 95+/100 where supported by experience
          </p>
        </Card>

        <Card className="p-5 border-border bg-card paper-texture">
          <div className="flex items-center justify-between text-xs font-mono text-muted-foreground mb-1">
            <span>AVERAGE ATS PARSING</span>
            <CheckCircle2 className="h-4 w-4 text-accent" />
          </div>
          <div className="text-3xl font-extrabold font-mono text-foreground">
            {dashboard?.average_ats_score ? `${dashboard.average_ats_score}/100` : "—"}
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Verified text extraction &amp; heading hierarchy
          </p>
        </Card>
      </div>

      {/* Recent Projects & Versions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Projects */}
        <Card className="p-5 border-border bg-card paper-texture">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-sm flex items-center gap-2">
              <FolderOpen className="h-4 w-4 text-accent" />
              <span>Recent Resume Projects</span>
            </h3>
            <span className="text-xs font-mono text-muted-foreground">
              {dashboard?.recent_projects.length ?? 0} projects
            </span>
          </div>

          {!dashboard?.recent_projects.length ? (
            <div className="py-10 text-center space-y-2 border border-dashed border-border rounded-lg">
              <FileText className="h-8 w-8 text-muted-foreground/50 mx-auto" />
              <div className="text-sm font-medium text-foreground">
                No resume projects yet
              </div>
              <p className="text-xs text-muted-foreground max-w-xs mx-auto">
                Click &ldquo;New Optimization&rdquo; to analyze a Job Description against your LaTeX resume.
              </p>
              <Button size="sm" variant="outline" onClick={onNewOptimization} className="mt-2">
                Start First Optimization
              </Button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {dashboard.recent_projects.map((proj) => (
                <div
                  key={proj.project_id}
                  className="p-3.5 rounded-lg border border-border bg-secondary/30 hover:bg-secondary/60 transition-colors flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-foreground truncate">
                      {proj.title}
                    </div>
                    <div className="text-xs text-muted-foreground font-mono">
                      {proj.company_name || "Target Company"} • {proj.version_count} version(s)
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Badge variant="secondary" className="font-mono text-xs text-accent">
                      JD {proj.latest_jd_score}
                    </Badge>
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-xs h-7"
                      onClick={() => onOpenVersion(proj.latest_version_id)}
                    >
                      Open
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Saved Resume Versions & Downloads */}
        <Card className="p-5 border-border bg-card paper-texture">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-sm flex items-center gap-2">
              <History className="h-4 w-4 text-accent" />
              <span>Optimization History &amp; Downloads</span>
            </h3>
            <span className="text-xs font-mono text-muted-foreground">
              {dashboard?.recent_versions.length ?? 0} versions
            </span>
          </div>

          {!dashboard?.recent_versions.length ? (
            <div className="py-10 text-center space-y-2 border border-dashed border-border rounded-lg">
              <History className="h-8 w-8 text-muted-foreground/50 mx-auto" />
              <div className="text-sm font-medium text-foreground">
                No optimization history
              </div>
              <p className="text-xs text-muted-foreground max-w-xs mx-auto">
                Every optimization creates a versioned snapshot with downloadable PDF and .tex source.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {dashboard.recent_versions.map((ver) => (
                <div
                  key={ver.version_id}
                  className="p-3 rounded-lg border border-border bg-secondary/20 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="text-[10px] font-mono">
                        v{ver.version_number}
                      </Badge>
                      <span className="text-xs font-semibold text-foreground truncate">
                        {ver.job_title}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-muted-foreground mt-0.5">
                      JD: <b className="text-accent">{ver.jd_alignment_score}</b> • ATS:{" "}
                      <b>{ver.ats_compatibility_score}</b> • {ver.compiler_used}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs"
                      onClick={() => onOpenVersion(ver.version_id)}
                    >
                      Inspect
                    </Button>
                    <Button
                      size="icon"
                      variant="outline"
                      className="h-7 w-7"
                      title="Download PDF"
                      onClick={async () => {
                        if (backendOnline) {
                          window.open(getDownloadUrl(`/api/resume/${ver.version_id}/download/pdf`), "_blank");
                          return;
                        }
                        const det = await fetchVersionDetails(ver.version_id);
                        const a = document.createElement("a");
                        a.href = det.pdf_download_url;
                        a.download = `ResumeForge_v${ver.version_number}.pdf`;
                        a.click();
                      }}
                    >
                      <Download className="h-3.5 w-3.5 text-accent" />
                    </Button>
                    <Button
                      size="icon"
                      variant="outline"
                      className="h-7 w-7"
                      title="Download .tex"
                      onClick={async () => {
                        if (backendOnline) {
                          window.open(getDownloadUrl(`/api/resume/${ver.version_id}/download/latex`), "_blank");
                          return;
                        }
                        const det = await fetchVersionDetails(ver.version_id);
                        const a = document.createElement("a");
                        a.href = det.latex_download_url;
                        a.download = `ResumeForge_v${ver.version_number}.tex`;
                        a.click();
                      }}
                    >
                      <Code2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Priority 6: ATS Score Trends, Version Comparison & Latest Agent Activity */}
      {dashboard && dashboard.recent_versions.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* ATS Score Trends & Version Comparison */}
          <Card className="p-5 border-border bg-card paper-texture space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-accent" />
                <span>ATS Score Trends &amp; Version Comparison</span>
              </h3>
              <Badge variant="outline" className="text-[10px] font-mono">
                Last {Math.min(6, dashboard.recent_versions.length)} runs
              </Badge>
            </div>

            {/* Compact Trend Bars */}
            <div className="space-y-2">
              {[...dashboard.recent_versions]
                .slice(0, 6)
                .reverse()
                .map((ver) => (
                  <div key={ver.version_id} className="space-y-1 text-xs">
                    <div className="flex justify-between font-mono text-[11px]">
                      <span className="text-foreground truncate max-w-[200px]">
                        v{ver.version_number} • {ver.job_title}
                      </span>
                      <span className="text-accent font-semibold">
                        JD {ver.jd_alignment_score} | ATS {ver.ats_compatibility_score}
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-secondary rounded-full overflow-hidden">
                      <div
                        className="h-full bg-accent rounded-full"
                        style={{ width: `${Math.min(100, ver.jd_alignment_score)}%` }}
                      />
                    </div>
                  </div>
                ))}
            </div>

            {/* Latest vs Previous Comparison */}
            {dashboard.recent_versions.length >= 2 && (
              <div className="pt-3 border-t border-border/60 text-xs space-y-2">
                <div className="font-mono text-[11px] uppercase text-muted-foreground flex items-center gap-1.5">
                  <GitCompare className="h-3.5 w-3.5 text-accent" />
                  <span>Latest (v{dashboard.recent_versions[0].version_number}) vs Previous (v{dashboard.recent_versions[1].version_number})</span>
                </div>
                <div className="grid grid-cols-3 gap-2 font-mono text-[11px]">
                  <div className="p-2 rounded bg-secondary/40 border border-border">
                    <div className="text-muted-foreground">JD Delta</div>
                    <div className="font-bold text-accent">
                      {(dashboard.recent_versions[0].jd_alignment_score - dashboard.recent_versions[1].jd_alignment_score).toFixed(1)}
                    </div>
                  </div>
                  <div className="p-2 rounded bg-secondary/40 border border-border">
                    <div className="text-muted-foreground">Skills Match</div>
                    <div className="font-bold text-foreground">
                      {dashboard.recent_versions[0].technical_skills_match ?? 0}%
                    </div>
                  </div>
                  <div className="p-2 rounded bg-secondary/40 border border-border">
                    <div className="text-muted-foreground">Mandatory</div>
                    <div className="font-bold text-foreground">
                      {dashboard.recent_versions[0].mandatory_qualification_coverage ?? 0}%
                    </div>
                  </div>
                </div>
              </div>
            )}
          </Card>

          {/* Latest Multi-Agent Execution Activity */}
          <AgentActivityPanel
            activities={dashboard.recent_versions[0]?.agent_activity || []}
            title="Latest Run Agent Execution Status"
          />
        </div>
      )}
    </div>
  );
}
