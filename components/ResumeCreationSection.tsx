import * as React from "react";
import Link from "next/link";
import {
  FileCode2,
  Sparkles,
  ArrowRight,
  CheckCircle2,
  ShieldCheck,
  Layers,
  Gauge,
} from "lucide-react";
import { Card } from "./ui/Card";
import { Badge } from "./ui/Badge";
import { Button } from "./ui/Button";

export function ResumeCreationSection() {
  const highlights = [
    {
      icon: Layers,
      title: "LaTeX Structure Preservation",
      desc: "Preserves your original \\documentclass, packages, custom commands, margins, and typography.",
    },
    {
      icon: Gauge,
      title: "Deterministic ATS Engine",
      desc: "Independent 100-point weighted evaluation separating JD Alignment from PDF Parsing Compatibility.",
    },
    {
      icon: ShieldCheck,
      title: "Zero Fabrication Guarantee",
      desc: "Distinguishes keyword phrasing gaps from missing experience; never invents skills or metrics.",
    },
  ];

  return (
    <section id="resume-creation" className="mb-16 scroll-mt-20">
      <div className="flex items-center gap-2 mb-2">
        <FileCode2 className="h-6 w-6 text-accent" />
        <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
          Resume Creation
        </h2>
      </div>
      <p className="text-sm text-muted-foreground mb-6">
        Flagship full-stack AI engineering tool: transform an existing LaTeX resume into a job-specific, ATS-compatible PDF.
      </p>

      <Card className="p-6 sm:p-8 paper-texture border-accent/40 bg-card shadow-sm hover:shadow-lg transition-all duration-200 relative overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant="secondary"
                className="bg-accent/20 text-accent font-mono text-[11px] font-bold border-accent/40"
              >
                FLAGSHIP FULL-STACK APP
              </Badge>
              <Badge variant="outline" className="font-mono text-[11px]">
                Next.js • FastAPI • LaTeX → PDF
              </Badge>
            </div>

            <h3 className="text-2xl font-extrabold text-foreground tracking-tight">
              ResumeForge AI
            </h3>
            <p className="text-xs font-mono text-accent font-semibold">
              Your Experience. Their Requirements. One Optimized Resume.
            </p>
            <p className="text-sm text-muted-foreground leading-relaxed">
              An intelligent resume optimization platform featuring a 3-stage workflow (Input, Gap Analysis, Optimization Results), an integrated side-by-side LaTeX editor, isolated PDF compilation &amp; text-integrity validation, and version management.
            </p>
          </div>

          <div className="shrink-0">
            <Link href="/resumeforge">
              <Button variant="default" size="lg" className="gap-2 font-semibold w-full sm:w-auto">
                <Sparkles className="h-4 w-4 text-accent" />
                <span>Launch ResumeForge AI</span>
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-6 pt-6 border-t border-border/60">
          {highlights.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="p-3.5 rounded-lg bg-secondary/40 border border-border/70 space-y-1"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                  <Icon className="h-3.5 w-3.5 text-accent" />
                  <span>{item.title}</span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {item.desc}
                </p>
              </div>
            );
          })}
        </div>
      </Card>
    </section>
  );
}
