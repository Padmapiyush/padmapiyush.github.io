import * as React from "react";
import {
  FileText,
  Upload,
  Sparkles,
  ArrowRight,
  Code2,
  CheckCircle2,
  Wand2,
} from "lucide-react";
import { Card } from "../ui/Card";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { SAMPLE_JD_TEXT, SAMPLE_LATEX_RESUME } from "../../lib/resumeforge/types";
import { uploadFile } from "../../lib/resumeforge/api";

interface InputStageProps {
  jdText: string;
  setJdText: (val: string) => void;
  latexSource: string;
  setLatexSource: (val: string) => void;
  sourceType: string;
  setSourceType: (val: string) => void;
  isAnalyzing: boolean;
  onAnalyze: () => void;
}

export function InputStage({
  jdText,
  setJdText,
  latexSource,
  setLatexSource,
  sourceType,
  setSourceType,
  isAnalyzing,
  onAnalyze,
}: InputStageProps) {
  const [uploadError, setUploadError] = React.useState<string | null>(null);
  const jdFileRef = React.useRef<HTMLInputElement>(null);
  const resumeFileRef = React.useRef<HTMLInputElement>(null);

  const detectedDocClass = React.useMemo(() => {
    const m = latexSource.match(/\\documentclass(?:\[[^\]]*\])?\{([^}]+)\}/);
    return m ? m[1] : null;
  }, [latexSource]);

  const handleLoadSample = () => {
    setJdText(SAMPLE_JD_TEXT);
    setLatexSource(SAMPLE_LATEX_RESUME);
    setSourceType("tex");
    setUploadError(null);
  };

  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: "jd" | "resume"
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);

    try {
      // If plain .tex or .txt, we can also read client-side if backend is unreachable,
      // but try backend upload endpoint first for full PDF extraction support.
      try {
        const res = await uploadFile(file);
        if (target === "jd") {
          setJdText(res.content);
        } else {
          setLatexSource(res.content);
          setSourceType(res.source_type);
        }
      } catch (apiErr: any) {
        if (file.name.endsWith(".tex") || file.name.endsWith(".txt")) {
          const text = await file.text();
          if (target === "jd") {
            setJdText(text);
          } else {
            setLatexSource(text);
            setSourceType(file.name.endsWith(".tex") ? "tex" : "txt");
          }
        } else {
          throw apiErr;
        }
      }
    } catch (err: any) {
      setUploadError(err.message || "File upload failed.");
    } finally {
      e.target.value = "";
    }
  };

  const canAnalyze = jdText.trim().length >= 20 && latexSource.trim().length >= 20;

  return (
    <div className="space-y-6">
      {/* Top Helper Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-foreground">
            Step 1: Job Description &amp; Resume Source
          </h2>
          <p className="text-xs text-muted-foreground">
            Paste or upload your target Job Description and existing LaTeX (.tex) or PDF/TXT resume.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={handleLoadSample}
          className="gap-1.5 text-xs font-mono self-start sm:self-auto"
        >
          <Wand2 className="h-3.5 w-3.5 text-accent" />
          <span>Load Sample LaTeX &amp; JD</span>
        </Button>
      </div>

      {uploadError && (
        <div className="p-3 rounded-lg border border-destructive/40 bg-destructive/10 text-xs text-destructive">
          {uploadError}
        </div>
      )}

      {/* Two Primary Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* LEFT PANEL: Job Description */}
        <Card className="p-5 border-border bg-card paper-texture flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-accent" />
              <h3 className="font-bold text-sm text-foreground">Job Description (JD)</h3>
            </div>

            <div>
              <input
                ref={jdFileRef}
                type="file"
                accept=".txt,.pdf"
                className="hidden"
                onChange={(e) => handleFileUpload(e, "jd")}
              />
              <Button
                variant="outline"
                size="sm"
                className="h-7 text-xs gap-1.5"
                onClick={() => jdFileRef.current?.click()}
              >
                <Upload className="h-3 w-3" />
                <span>Upload JD</span>
              </Button>
            </div>
          </div>

          <textarea
            value={jdText}
            onChange={(e) => setJdText(e.target.value)}
            placeholder="Paste the complete Job Description here (title, responsibilities, required & preferred qualifications)..."
            className="w-full h-80 rounded-lg border border-border bg-background/60 p-3.5 text-xs sm:text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent/50 resize-y font-sans leading-relaxed"
          />

          <div className="flex items-center justify-between mt-2.5 text-[11px] font-mono text-muted-foreground">
            <span>{jdText.trim().split(/\s+/).filter(Boolean).length} words</span>
            <span>Supports plain text, TXT, or PDF extraction</span>
          </div>
        </Card>

        {/* RIGHT PANEL: Resume / LaTeX Source */}
        <Card className="p-5 border-border bg-card paper-texture flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Code2 className="h-4 w-4 text-accent" />
              <h3 className="font-bold text-sm text-foreground">Existing Resume (.tex / .pdf / .txt)</h3>
            </div>

            <div className="flex items-center gap-2">
              {detectedDocClass && (
                <Badge variant="secondary" className="text-[10px] font-mono text-accent">
                  <CheckCircle2 className="h-3 w-3 mr-1" />
                  LaTeX: {detectedDocClass}
                </Badge>
              )}
              <input
                ref={resumeFileRef}
                type="file"
                accept=".tex,.pdf,.txt"
                className="hidden"
                onChange={(e) => handleFileUpload(e, "resume")}
              />
              <Button
                variant="outline"
                size="sm"
                className="h-7 text-xs gap-1.5"
                onClick={() => resumeFileRef.current?.click()}
              >
                <Upload className="h-3 w-3" />
                <span>Upload .tex / .pdf</span>
              </Button>
            </div>
          </div>

          <textarea
            value={latexSource}
            onChange={(e) => {
              setLatexSource(e.target.value);
              if (e.target.value.includes("\\documentclass")) {
                setSourceType("tex");
              }
            }}
            placeholder="Paste your LaTeX (.tex) resume source here to preserve original formatting, margins, and custom commands..."
            className="w-full h-80 rounded-lg border border-border bg-background/60 p-3.5 text-xs font-mono text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent/50 resize-y leading-relaxed"
            spellCheck={false}
          />

          <div className="flex items-center justify-between mt-2.5 text-[11px] font-mono text-muted-foreground">
            <span>Source type: {sourceType.toUpperCase()}</span>
            <span>{latexSource.length} chars • Original source never overwritten</span>
          </div>
        </Card>
      </div>

      {/* Primary CTA */}
      <div className="flex justify-end">
        <Button
          variant="default"
          size="lg"
          disabled={!canAnalyze || isAnalyzing}
          onClick={onAnalyze}
          className="gap-2 font-semibold px-8"
        >
          <Sparkles className="h-4 w-4 text-accent" />
          <span>{isAnalyzing ? "Analyzing JD & Resume..." : "Analyze My Resume"}</span>
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
