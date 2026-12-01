import * as React from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Sparkles,
  FileSearch,
  ShieldAlert,
} from "lucide-react";
import { Card } from "../ui/Card";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import {
  ATSEvaluationResult,
  GapAnalysisResult,
  JDAnalysisResult,
  ParsedResume,
} from "../../lib/resumeforge/types";

interface AnalysisStageProps {
  jdAnalysis: JDAnalysisResult;
  parsedResume: ParsedResume;
  gapAnalysis: GapAnalysisResult;
  atsBefore: ATSEvaluationResult;
  isOptimizing: boolean;
  onBack: () => void;
  onOptimize: () => void;
}

export function AnalysisStage({
  jdAnalysis,
  parsedResume,
  gapAnalysis,
  atsBefore,
  isOptimizing,
  onBack,
  onOptimize,
}: AnalysisStageProps) {
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-foreground">
            Step 2: JD Alignment &amp; Gap Analysis
          </h2>
          <p className="text-xs text-muted-foreground">
            Distinguishing between keyword phrasing gaps and genuine missing experience—no fabricated skills recommended.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={onBack} className="gap-1.5">
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Edit Inputs</span>
          </Button>
          <Button
            variant="default"
            size="sm"
            disabled={isOptimizing}
            onClick={onOptimize}
            className="gap-1.5 font-semibold"
          >
            <Sparkles className="h-3.5 w-3.5 text-accent" />
            <span>{isOptimizing ? "Optimizing & Compiling..." : "Optimize My Resume"}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* Baseline Scores Banner */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <Card className="p-4 border-border bg-card paper-texture">
          <div className="text-[11px] font-mono text-muted-foreground">BASELINE JD SCORE</div>
          <div className="text-2xl font-extrabold font-mono text-accent">
            {atsBefore.jd_alignment_score}/100
          </div>
          <div className="text-[11px] text-muted-foreground">{atsBefore.interpretation}</div>
        </Card>
        <Card className="p-4 border-border bg-card paper-texture">
          <div className="text-[11px] font-mono text-muted-foreground">ATS PARSING SCORE</div>
          <div className="text-2xl font-extrabold font-mono text-foreground">
            {atsBefore.ats_compatibility_score}/100
          </div>
          <div className="text-[11px] text-muted-foreground">
            Confidence: {atsBefore.scoring_confidence}
          </div>
        </Card>
        <Card className="p-4 border-border bg-card paper-texture">
          <div className="text-[11px] font-mono text-muted-foreground">STRONG MATCHES</div>
          <div className="text-2xl font-extrabold font-mono text-emerald-500">
            {gapAnalysis.matched_count}
          </div>
          <div className="text-[11px] text-muted-foreground">
            {gapAnalysis.partial_count} partial • {gapAnalysis.missing_count} missing
          </div>
        </Card>
        <Card className="p-4 border-border bg-card paper-texture">
          <div className="text-[11px] font-mono text-muted-foreground">TEMPLATE DETECTED</div>
          <div className="text-lg font-bold font-mono text-foreground truncate">
            {parsedResume.latex_metadata.is_latex
              ? `LaTeX (${parsedResume.latex_metadata.document_class || "tex"})`
              : parsedResume.source_type.toUpperCase()}
          </div>
          <div className="text-[11px] text-muted-foreground">
            {parsedResume.latex_metadata.has_two_columns ? "Two-column layout" : "Single-column ATS safe"}
          </div>
        </Card>
      </div>

      {/* JD Overview & Resume Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5 border-border bg-card paper-texture space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm flex items-center gap-2">
              <FileSearch className="h-4 w-4 text-accent" />
              <span>JD Extraction Report</span>
            </h3>
            <Badge variant="outline" className="text-[10px] font-mono">
              {jdAnalysis.analysis_mode}
            </Badge>
          </div>
          <div className="text-sm">
            <span className="font-bold text-foreground">{jdAnalysis.job_title}</span>
            {jdAnalysis.company_name && (
              <span className="text-muted-foreground"> at {jdAnalysis.company_name}</span>
            )}
            {jdAnalysis.required_experience && (
              <div className="text-xs font-mono text-accent mt-0.5">
                Required Experience: {jdAnalysis.required_experience}
              </div>
            )}
          </div>
          <div>
            <div className="text-[11px] font-mono uppercase text-muted-foreground mb-1.5">
              Extracted Technical Skills &amp; Tools
            </div>
            <div className="flex flex-wrap gap-1.5">
              {jdAnalysis.technical_skills.map((skill) => (
                <Badge key={skill} variant="secondary" className="text-xs font-normal">
                  {skill}
                </Badge>
              ))}
            </div>
          </div>
        </Card>

        <Card className="p-5 border-border bg-card paper-texture space-y-3">
          <h3 className="font-bold text-sm text-foreground">Parsed Candidate Resume</h3>
          <div className="text-xs text-muted-foreground space-y-1">
            <div>
              <strong className="text-foreground">Candidate:</strong>{" "}
              {parsedResume.personal_info.name || "Detected from source"}{" "}
              {parsedResume.personal_info.email ? `(${parsedResume.personal_info.email})` : ""}
            </div>
            <div>
              <strong className="text-foreground">Roles Parsed:</strong>{" "}
              {parsedResume.experiences.length} position(s) •{" "}
              <strong className="text-foreground">Projects:</strong> {parsedResume.projects.length}
            </div>
            <div>
              <strong className="text-foreground">Quantified Metrics Found:</strong>{" "}
              {parsedResume.quantifiable_metrics.join(", ") || "None detected"}
            </div>
          </div>
          {gapAnalysis.missing_mandatory_skills.length > 0 && (
            <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs">
              <div className="font-semibold text-amber-500 flex items-center gap-1.5 mb-1">
                <ShieldAlert className="h-3.5 w-3.5" />
                <span>Missing Mandatory JD Requirements</span>
              </div>
              <p className="text-muted-foreground">
                {gapAnalysis.missing_mandatory_skills.join(", ")} — will NOT be fabricated during optimization.
              </p>
            </div>
          )}
        </Card>
      </div>

      {/* Gap Analysis Comparison Table */}
      <Card className="p-5 border-border bg-card paper-texture overflow-hidden">
        <h3 className="font-bold text-sm text-foreground mb-3">
          Requirement-by-Requirement Gap Analysis
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-border text-muted-foreground font-mono">
                <th className="py-2 pr-4">JD Requirement</th>
                <th className="py-2 pr-4">Tier</th>
                <th className="py-2 pr-4">Resume Evidence</th>
                <th className="py-2 pr-4">Match Status</th>
                <th className="py-2">Recommendation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {gapAnalysis.items.map((item, idx) => (
                <tr key={idx} className="hover:bg-secondary/20">
                  <td className="py-2.5 pr-4 font-semibold text-foreground whitespace-nowrap">
                    {item.jd_requirement}
                  </td>
                  <td className="py-2.5 pr-4">
                    <Badge variant="outline" className="text-[10px] font-mono">
                      {item.tier}
                    </Badge>
                  </td>
                  <td className="py-2.5 pr-4 text-muted-foreground max-w-xs">
                    {item.resume_evidence}
                  </td>
                  <td className="py-2.5 pr-4 whitespace-nowrap">
                    {item.match_status === "Strong Match" ? (
                      <span className="inline-flex items-center gap-1 text-emerald-500 font-semibold">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Strong Match
                      </span>
                    ) : item.match_status === "Partial Match" ? (
                      <span className="inline-flex items-center gap-1 text-amber-500 font-semibold">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Partial Match
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-red-400 font-semibold">
                        <AlertCircle className="h-3.5 w-3.5" />
                        Missing
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 text-muted-foreground max-w-xs">
                    {item.recommendation}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Bottom CTA */}
      <div className="flex justify-end">
        <Button
          variant="default"
          size="lg"
          disabled={isOptimizing}
          onClick={onOptimize}
          className="gap-2 font-semibold px-8"
        >
          <Sparkles className="h-4 w-4 text-accent" />
          <span>{isOptimizing ? "Running Optimize → Validate → Review Loop..." : "Optimize My Resume"}</span>
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
