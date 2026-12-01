import * as React from "react";
import { CheckCircle2, AlertCircle, Clock, Cpu, MinusCircle } from "lucide-react";
import { Card } from "../ui/Card";
import { Badge } from "../ui/Badge";
import { AgentActivityRecord } from "../../lib/resumeforge/types";

interface AgentActivityPanelProps {
  activities: AgentActivityRecord[];
  title?: string;
}

export function AgentActivityPanel({
  activities,
  title = "Multi-Agent Execution Activity",
}: AgentActivityPanelProps) {
  if (!activities || activities.length === 0) {
    return (
      <Card className="p-5 border-border bg-card paper-texture">
        <div className="flex items-center gap-2 mb-2">
          <Cpu className="h-4 w-4 text-accent" />
          <h3 className="font-bold text-sm text-foreground">{title}</h3>
        </div>
        <p className="text-xs text-muted-foreground">
          No agent execution trace recorded yet. Run an optimization to inspect real per-agent timings and outputs.
        </p>
      </Card>
    );
  }

  const totalMs = activities.reduce((acc, a) => acc + (a.duration_ms || 0), 0);

  return (
    <Card className="p-5 border-border bg-card paper-texture space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Cpu className="h-4 w-4 text-accent" />
          <h3 className="font-bold text-sm text-foreground">{title}</h3>
        </div>
        <Badge variant="outline" className="text-[10px] font-mono">
          {activities.length} agents • {totalMs} ms total
        </Badge>
      </div>

      <div className="divide-y divide-border/50">
        {activities.map((act, idx) => (
          <div key={`${act.agent_name}-${idx}`} className="py-2.5 flex items-start justify-between gap-3 text-xs">
            <div className="flex items-start gap-2.5 min-w-0">
              {act.status === "completed" ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
              ) : act.status === "failed" ? (
                <AlertCircle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
              ) : (
                <MinusCircle className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <div className="font-semibold text-foreground">{act.agent_name}</div>
                <div className="text-muted-foreground leading-relaxed">{act.summary}</div>
                {act.error && (
                  <div className="text-[11px] text-destructive font-mono mt-0.5">
                    Error: {act.error}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0 font-mono text-[11px] text-muted-foreground">
              <Clock className="h-3 w-3" />
              <span>{act.duration_ms} ms</span>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}
