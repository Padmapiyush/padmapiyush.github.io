import * as React from "react";
import {
  Check,
  X,
  ShieldCheck,
  AlertTriangle,
  Sparkles,
  GitCompare,
} from "lucide-react";
import { Card } from "../ui/Card";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { BulletDiff, FactualAuditResult } from "../../lib/resumeforge/types";

interface ResumeComparisonViewProps {
  originalSummary: string;
  improvedSummary: string;
  summaryAccepted: boolean;
  onToggleSummary: (accept: boolean) => void;
  bulletDiffs: BulletDiff[];
  onToggleBullet: (diffId: string, accept: boolean) => void;
  keywordImprovements: string[];
  factualAudit: FactualAuditResult;
}

export function ResumeComparisonView({
  originalSummary,
  improvedSummary,
  summaryAccepted,
  onToggleSummary,
  bulletDiffs,
  onToggleBullet,
  keywordImprovements,
  factualAudit,
}: ResumeComparisonViewProps) {
  return (
    <div className="space-y-4">
      {/* Factual Integrity Audit Banner (Priority 5) */}
      <Card
        className={`p-4 border text-xs space-y-1.5 ${
          factualAudit.passed
            ? "border-emerald-500/30 bg-emerald-500/5"
            : "border-amber-500/40 bg-amber-500/10"
        }`}
      >
        <div className="flex items-center justify-between">
          <div className="font-bold flex items-center gap-1.5 text-foreground">
            {factualAudit.passed ? (
              <ShieldCheck className="h-4 w-4 text-emerald-500" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-amber-500" />
            )}
            <span>Resume Quality &amp; Factual Integrity Audit</span>
          </div>
          <Badge variant="outline" className="text-[10px] font-mono">
            {factualAudit.passed ? "VERIFIED" : "FLAGGED CLAIMS"}
          </Badge>
        </div>
        {factualAudit.notes.map((n, i) => (
          <p key={i} className="text-muted-foreground">
            {n}
          </p>
        ))}
        {factualAudit.flagged_unsupported_claims.length > 0 && (
          <div className="text-amber-500 font-mono">
            Unsupported claims flagged: {factualAudit.flagged_unsupported_claims.join(" | ")}
          </div>
        )}
        {factualAudit.dropped_metrics.length > 0 && (
          <div className="text-destructive font-mono">
            Dropped metrics prevented: {factualAudit.dropped_metrics.join(" | ")}
          </div>
        )}
      </Card>

      {/* Keyword Improvements */}
      {keywordImprovements.length > 0 && (
        <Card className="p-4 border-border bg-card paper-texture space-y-2">
          <div className="text-xs font-mono uppercase text-accent font-semibold flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Added / Surfaced Keyword Improvements</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {keywordImprovements.map((kw, i) => (
              <Badge key={i} variant="secondary" className="text-[11px] font-normal text-emerald-500">
                + {kw}
              </Badge>
            ))}
          </div>
        </Card>
      )}

      {/* Summary Comparison with Accept / Reject */}
      {originalSummary && improvedSummary && originalSummary !== improvedSummary && (
        <Card className="p-4 border-border bg-card paper-texture space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-foreground">
              <GitCompare className="h-3.5 w-3.5 text-accent" />
              <span>Professional Summary Comparison</span>
              <Badge
                variant={summaryAccepted ? "secondary" : "outline"}
                className="text-[10px] font-mono"
              >
                {summaryAccepted ? "Accepted" : "Rejected (Original Kept)"}
              </Badge>
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant={summaryAccepted ? "default" : "outline"}
                className="h-7 px-2.5 text-xs gap-1"
                onClick={() => onToggleSummary(true)}
              >
                <Check className="h-3 w-3" />
                <span>Accept</span>
              </Button>
              <Button
                size="sm"
                variant={!summaryAccepted ? "destructive" : "outline"}
                className="h-7 px-2.5 text-xs gap-1"
                onClick={() => onToggleSummary(false)}
              >
                <X className="h-3 w-3" />
                <span>Reject</span>
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            <div className="p-3 rounded bg-background/60 border border-border/60 text-muted-foreground">
              <div className="text-[10px] font-mono uppercase mb-1 text-red-400">
                Original Summary
              </div>
              {originalSummary}
            </div>
            <div className="p-3 rounded bg-emerald-500/5 border border-emerald-500/30 text-foreground">
              <div className="text-[10px] font-mono uppercase mb-1 text-emerald-500">
                Optimized Summary
              </div>
              {improvedSummary}
            </div>
          </div>
        </Card>
      )}

      {/* Experience Bullet Diffs with Accept / Reject & Evidence Trace */}
      <Card className="p-4 border-border bg-card paper-texture space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-sm text-foreground">
            Bullet-by-Bullet Comparison ({bulletDiffs.length} change(s))
          </h3>
          <span className="text-[11px] font-mono text-muted-foreground">
            Accept or reject individual modifications
          </span>
        </div>

        {bulletDiffs.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No bullet rewrites were needed—your original experience phrasing was preserved verbatim while bullets and skills were prioritized by JD relevance.
          </p>
        ) : (
          <div className="space-y-3">
            {bulletDiffs.map((diff) => (
              <div
                key={diff.id}
                className={`p-3.5 rounded-lg border text-xs space-y-2 ${
                  diff.factual_status === "flagged"
                    ? "border-amber-500/40 bg-amber-500/5"
                    : diff.accepted
                    ? "border-border bg-secondary/20"
                    : "border-border/50 bg-background/40 opacity-75"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-accent">{diff.section}</span>
                    <Badge
                      variant={diff.factual_status === "verified" ? "secondary" : "destructive"}
                      className="text-[10px] font-mono"
                    >
                      {diff.factual_status === "verified" ? "Evidence Verified" : "Flagged"}
                    </Badge>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant={diff.accepted ? "default" : "outline"}
                      className="h-6 px-2 text-[11px] gap-1"
                      onClick={() => onToggleBullet(diff.id, true)}
                    >
                      <Check className="h-3 w-3" />
                      <span>Accept</span>
                    </Button>
                    <Button
                      size="sm"
                      variant={!diff.accepted ? "destructive" : "outline"}
                      className="h-6 px-2 text-[11px] gap-1"
                      onClick={() => onToggleBullet(diff.id, false)}
                    >
                      <X className="h-3 w-3" />
                      <span>Reject</span>
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="p-2.5 rounded bg-background/60 border border-border/60 text-muted-foreground">
                    <div className="text-[10px] font-mono uppercase mb-1 text-red-400">
                      Original
                    </div>
                    {diff.original}
                  </div>
                  <div className="p-2.5 rounded bg-emerald-500/5 border border-emerald-500/30 text-foreground">
                    <div className="text-[10px] font-mono uppercase mb-1 text-emerald-500">
                      Optimized
                    </div>
                    {diff.optimized}
                  </div>
                </div>

                <div className="text-[11px] text-muted-foreground flex flex-wrap justify-between gap-2 pt-1">
                  <span>{diff.evidence_trace || diff.reason}</span>
                  {diff.unsupported_flags.length > 0 && (
                    <span className="text-amber-500 font-mono">
                      Warning: {diff.unsupported_flags.join(", ")}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
