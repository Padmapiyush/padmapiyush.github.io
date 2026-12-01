import * as React from "react";
import {
  Code2,
  Play,
  RotateCcw,
  Undo2,
  Redo2,
  Columns2,
  FileCode2,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { Card } from "../ui/Card";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { PDFValidationReport } from "../../lib/resumeforge/types";

interface LatexEditorProps {
  originalLatex: string;
  currentLatex: string;
  onChangeLatex: (next: string) => void;
  onCompile: () => void;
  isCompiling: boolean;
  pdfValidation: PDFValidationReport | null;
  compileError: string | null;
}

export function LatexEditor({
  originalLatex,
  currentLatex,
  onChangeLatex,
  onCompile,
  isCompiling,
  pdfValidation,
  compileError,
}: LatexEditorProps) {
  const [history, setHistory] = React.useState<string[]>([currentLatex]);
  const [histIdx, setHistIdx] = React.useState<number>(0);
  const [sideBySide, setSideBySide] = React.useState<boolean>(false);

  const handleEdit = (val: string) => {
    const nextHist = history.slice(0, histIdx + 1);
    nextHist.push(val);
    setHistory(nextHist);
    setHistIdx(nextHist.length - 1);
    onChangeLatex(val);
  };

  const handleUndo = () => {
    if (histIdx > 0) {
      const nextIdx = histIdx - 1;
      setHistIdx(nextIdx);
      onChangeLatex(history[nextIdx]);
    }
  };

  const handleRedo = () => {
    if (histIdx < history.length - 1) {
      const nextIdx = histIdx + 1;
      setHistIdx(nextIdx);
      onChangeLatex(history[nextIdx]);
    }
  };

  const handleRestoreOriginal = () => {
    handleEdit(originalLatex);
  };

  // Compute modified line numbers relative to originalLatex
  const modifiedLineSet = React.useMemo(() => {
    const origLines = new Set(originalLatex.split("\n").map((l) => l.trim()));
    const set = new Set<number>();
    currentLatex.split("\n").forEach((ln, idx) => {
      if (ln.trim() && !origLines.has(ln.trim())) {
        set.add(idx + 1);
      }
    });
    return set;
  }, [originalLatex, currentLatex]);

  return (
    <Card className="p-5 border-border bg-card paper-texture space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border/60">
        <div className="flex items-center gap-2">
          <Code2 className="h-4 w-4 text-accent" />
          <h3 className="font-bold text-sm text-foreground">
            Integrated LaTeX Source Editor
          </h3>
          {modifiedLineSet.size > 0 && (
            <Badge variant="secondary" className="text-[10px] font-mono text-accent">
              {modifiedLineSet.size} modified line(s)
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            onClick={handleUndo}
            disabled={histIdx <= 0}
            className="h-7 px-2 text-xs gap-1"
            title="Undo"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleRedo}
            disabled={histIdx >= history.length - 1}
            className="h-7 px-2 text-xs gap-1"
            title="Redo"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSideBySide(!sideBySide)}
            className="h-7 px-2.5 text-xs gap-1 font-mono"
          >
            <Columns2 className="h-3.5 w-3.5 text-accent" />
            <span>{sideBySide ? "Single View" : "Side-by-Side"}</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleRestoreOriginal}
            className="h-7 px-2.5 text-xs gap-1"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Restore Original</span>
          </Button>
          <Button
            variant="default"
            size="sm"
            onClick={onCompile}
            disabled={isCompiling}
            className="h-7 px-3 text-xs gap-1.5 font-semibold"
          >
            <Play className="h-3 w-3 text-accent" />
            <span>{isCompiling ? "Compiling..." : "Compile PDF"}</span>
          </Button>
        </div>
      </div>

      {/* Editor Area */}
      <div className={`grid gap-4 ${sideBySide ? "grid-cols-1 lg:grid-cols-2" : "grid-cols-1"}`}>
        {sideBySide && (
          <div className="space-y-1.5">
            <div className="text-[11px] font-mono text-muted-foreground flex items-center gap-1.5">
              <FileCode2 className="h-3.5 w-3.5" />
              <span>Original LaTeX Source (Read-Only)</span>
            </div>
            <pre className="w-full h-96 overflow-auto rounded-lg border border-border bg-secondary/30 p-3 text-[11px] font-mono text-muted-foreground leading-relaxed whitespace-pre-wrap">
              {originalLatex}
            </pre>
          </div>
        )}

        <div className="space-y-1.5">
          <div className="text-[11px] font-mono text-accent font-semibold flex items-center justify-between">
            <span>Optimized LaTeX Source (Editable)</span>
            <span className="text-muted-foreground font-normal">
              Preserves \documentclass, packages, margins &amp; commands
            </span>
          </div>
          <textarea
            value={currentLatex}
            onChange={(e) => handleEdit(e.target.value)}
            className="w-full h-96 rounded-lg border border-border bg-background/80 p-3.5 text-xs font-mono text-foreground focus:outline-none focus:ring-2 focus:ring-accent/50 resize-y leading-relaxed"
            spellCheck={false}
          />
        </div>
      </div>

      {/* Compiler Logs & Status */}
      {(compileError || pdfValidation) && (
        <div
          className={`p-3.5 rounded-lg border text-xs font-mono space-y-1.5 ${
            compileError || (pdfValidation && !pdfValidation.compiled)
              ? "border-destructive/40 bg-destructive/10 text-destructive"
              : "border-border bg-secondary/30 text-foreground"
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 font-semibold">
              {compileError || (pdfValidation && !pdfValidation.compiled) ? (
                <>
                  <AlertCircle className="h-4 w-4 text-destructive" />
                  <span>Compilation Failed</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  <span>
                    Compiled Successfully via {pdfValidation?.compiler_used} ({pdfValidation?.page_count} page(s),{" "}
                    {pdfValidation?.extracted_char_count} extracted chars)
                  </span>
                </>
              )}
            </div>
          </div>
          {compileError && <p>{compileError}</p>}
          {pdfValidation?.compiler_logs && (
            <pre className="text-[11px] text-muted-foreground whitespace-pre-wrap max-h-28 overflow-y-auto pt-1 border-t border-border/50">
              {pdfValidation.compiler_logs}
            </pre>
          )}
        </div>
      )}
    </Card>
  );
}
