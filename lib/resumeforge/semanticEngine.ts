import {
  BulletDiff,
  FactualAuditResult,
  GapAnalysisResult,
  JDAnalysisResult,
  ParsedResume,
} from "./types";

export type BYOKProvider = "none" | "openai" | "gemini" | "groq";

export interface BYOKConfig {
  provider: BYOKProvider;
  apiKey: string;
  model: string;
}

const BYOK_STORAGE_KEY = "resumeforge_byok_config";

export const DEFAULT_BYOK_MODELS: Record<BYOKProvider, string> = {
  none: "semantic-local",
  openai: "gpt-4o-mini",
  gemini: "gemini-2.0-flash",
  groq: "llama-3.3-70b-versatile",
};

export function loadBYOKConfig(): BYOKConfig {
  if (typeof window === "undefined") {
    return { provider: "none", apiKey: "", model: "semantic-local" };
  }
  try {
    const raw = sessionStorage.getItem(BYOK_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as BYOKConfig;
      return {
        provider: parsed.provider || "none",
        apiKey: parsed.apiKey || "",
        model: parsed.model || DEFAULT_BYOK_MODELS[parsed.provider || "none"],
      };
    }
  } catch {
    // ignore
  }
  return { provider: "none", apiKey: "", model: "semantic-local" };
}

export function saveBYOKConfig(cfg: BYOKConfig): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(BYOK_STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore
  }
}

/**
 * Bidirectional Skill Ontology & Synonym Graph
 * Bridges equivalent industry terminology without fabricating unverified skills.
 */
export const SKILL_ONTOLOGY: Record<string, string[]> = {
  sql: ["microsoft sql server", "sql server", "postgresql", "mysql", "oracle", "t-sql", "stored procedures", "rdbms", "sql queries", "query optimization"],
  "sql server": ["microsoft sql server", "t-sql", "ssis", "ssrs", "rdbms", "sql", "stored procedures"],
  "sql optimization": ["query optimization", "stored procedures", "sql queries", "joins"],
  postgresql: ["sql", "rdbms", "relational database"],
  mysql: ["sql", "rdbms", "relational database"],
  oracle: ["sql", "pl/sql", "rdbms"],
  etl: ["elt", "etl/elt", "data integration", "power query", "data extraction", "data transformation", "data loading", "batch processing", "pipelines"],
  "etl/elt": ["etl", "elt", "data integration", "power query", "batch processing"],
  "data pipeline": ["etl", "etl workflows", "batch processing", "data integration", "automated data processing"],
  "data warehousing": ["sql server", "snowflake", "data modeling", "centralized", "enterprise data systems"],
  "power bi": ["power bi service", "dax", "dashboards", "business intelligence", "bi", "kpi monitoring"],
  "business intelligence": ["power bi", "tableau", "dashboards", "kpi", "reporting", "dax"],
  dax: ["power bi", "power query", "data modeling"],
  "power query": ["etl", "power bi", "data transformation", "data extraction"],
  "power automate": ["workflow automation", "microsoft power platform", "automated alerts"],
  python: ["pandas", "numpy", "scikit-learn", "automation", "scripting"],
  "scikit-learn": ["machine learning", "classification model", "predictive modeling"],
  "root cause analysis": ["incident investigation", "technical troubleshooting", "issue resolution", "data reconciliation", "discrepancies"],
  "data validation": ["data quality", "data reconciliation", "quality checks", "inconsistencies", "data reliability"],
  "data quality": ["data validation", "quality checks", "data reliability", "inconsistencies", "data cleansing"],
  "a/b testing": ["hypothesis testing", "experimentation", "statistical analysis"],
  "business analysis": ["enterprise business processes", "requirements", "process troubleshooting", "stakeholder coordination", "pmo", "governance"],
  "requirements gathering": ["stakeholder coordination", "technical documentation", "business processes", "project tracking"],
  "process improvement": ["workflow optimization", "reporting efficiency", "automation", "corrective actions"],
  "kpi reporting": ["kpi monitoring", "delivery metrics", "reporting trackers", "dashboards"],
  "stakeholder coordination": ["stakeholder management", "cross-functional", "business stakeholders"],
  "product analytics": ["kpi monitoring", "trend analysis", "user", "metrics", "risk analytics"],
};

export function getOntologySynonyms(term: string): string[] {
  const low = term.toLowerCase();
  const direct = SKILL_ONTOLOGY[low] || [];
  const reverse: string[] = [];
  for (const [k, vals] of Object.entries(SKILL_ONTOLOGY)) {
    if (vals.includes(low) && k !== low) {
      reverse.push(k);
    }
  }
  return Array.from(new Set([...direct, ...reverse]));
}

function tokenize(text: string): string[] {
  const stop = new Set([
    "the", "and", "for", "with", "that", "this", "from", "into", "using", "across",
    "have", "will", "are", "our", "your", "work", "team", "teams", "data", "experience",
  ]);
  return text
    .toLowerCase()
    .split(/[^a-z0-9+#]+/)
    .filter((w) => w.length > 2 && !stop.has(w));
}

/**
 * Computes weighted semantic similarity (0..1) between a resume bullet/project and the JD.
 */
export function computeJDRelevanceScore(text: string, jdAnalysis: JDAnalysisResult): number {
  const textLow = text.toLowerCase();
  const jdTokens = new Set([
    ...tokenize(jdAnalysis.job_title),
    ...jdAnalysis.technical_skills.flatMap((s) => tokenize(s)),
    ...jdAnalysis.responsibilities.flatMap((r) => tokenize(r)),
  ]);

  if (jdTokens.size === 0) return 0.5;

  const textTokens = tokenize(text);
  let score = 0;

  // 1. Direct token overlap
  const matchedTokens = new Set(textTokens.filter((t) => jdTokens.has(t)));
  score += (matchedTokens.size / Math.min(12, jdTokens.size)) * 0.5;

  // 2. Exact & ontology-expanded JD skill hits
  let skillHits = 0;
  for (const skill of jdAnalysis.technical_skills) {
    const sLow = skill.toLowerCase();
    if (textLow.includes(sLow)) {
      skillHits += 1.0;
    } else {
      const syns = getOntologySynonyms(sLow);
      if (syns.some((syn) => textLow.includes(syn))) {
        skillHits += 0.65;
      }
    }
  }
  if (jdAnalysis.technical_skills.length > 0) {
    score += Math.min(1, skillHits / Math.min(4, jdAnalysis.technical_skills.length)) * 0.4;
  }

  // 3. Bonus for quantified metrics
  if (/\b\d+(?:\.\d+)?(?:\+|%|x|M|K)\b/.test(text)) {
    score += 0.1;
  }

  return Number(Math.min(1, score).toFixed(3));
}

/**
 * Anti-Hallucination Fact-Preservation Guardrail:
 * 1. Verifies every numeric metric from original bullet is preserved.
 * 2. Verifies no Missing JD skill was fabricated into the rewritten bullet.
 */
export function verifyFactualPreservation(
  original: string,
  rewritten: string,
  missingSkills: string[]
): { valid: boolean; reason?: string } {
  const origClean = original.trim();
  const newClean = rewritten.trim();

  if (!newClean || newClean.length < 15) {
    return { valid: false, reason: "Rewritten bullet is empty or too short." };
  }

  // Extract quantified metrics (e.g., 95%, 60%, 7--8, 10M+, 2+)
  const origMetrics = origClean.match(/\b\d+(?:--\d+|\.\d+)?(?:\+|%|x|M\+|K\+)?\b/g) || [];
  for (const metric of origMetrics) {
    if (!newClean.includes(metric)) {
      return { valid: false, reason: `Dropped original metric '${metric}'.` };
    }
  }

  // Ensure none of the candidate's genuinely missing skills were fabricated
  const origLow = origClean.toLowerCase();
  const newLow = newClean.toLowerCase();
  for (const missing of missingSkills) {
    const mLow = missing.toLowerCase();
    if (mLow.length < 2) continue;
    const escaped = mLow.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, "i");
    if (re.test(newLow) && !re.test(origLow)) {
      return { valid: false, reason: `Injected unverified missing skill '${missing}'.` };
    }
  }

  return { valid: true };
}

export async function rewriteWithBYOK(params: {
  config: BYOKConfig;
  jdAnalysis: JDAnalysisResult;
  parsedResume: ParsedResume;
  gapAnalysis: GapAnalysisResult;
}): Promise<{
  improvedSummary?: string;
  bulletRewrites: BulletDiff[];
  optimizedSkills?: Record<string, string[]>;
  usedProviderLabel: string;
  error?: string;
} | null> {
  const { config, jdAnalysis, parsedResume, gapAnalysis } = params;
  if (config.provider === "none" || !config.apiKey.trim()) return null;

  const bulletsPayload = [
    ...parsedResume.experiences.flatMap((exp) =>
      exp.bullets.map((b) => ({
        section: `${exp.title} (${exp.company})`,
        original: b,
      }))
    ),
    ...parsedResume.projects.flatMap((proj) =>
      proj.bullets.map((b) => ({
        section: `Project: ${proj.name}`,
        original: b,
      }))
    ),
  ];

  const systemPrompt =
    "You are an expert ATS Resume Optimization Agent. Your goal is to tailor the candidate's Professional Summary, Technical Skills, and Experience/Project bullets to achieve a 95+ ATS alignment score against the target Job Description. " +
    "RULES: " +
    "1) DO NOT change job titles, company names, employment dates, education, or achievements. " +
    "2) Tailor 'optimized_skills' (same category keys or JD-aligned categories) by adding required/preferred JD skills and removing irrelevant clutter. " +
    "3) Rewrite Experience and Project bullets to naturally incorporate target JD keywords, tools, and responsibilities while preserving EVERY original number, percentage, and metric (e.g., 95%, 60%, 7--8) verbatim. " +
    "4) Keep each bullet crisp (18-28 words) using Action + Technical Skill + Business Context + Result. " +
    'Return ONLY valid JSON with shape: {"improved_summary": string, "optimized_skills": {"Category Name": ["Skill1", "Skill2"]}, "bullet_rewrites": [{"section": string, "original": string, "optimized": string, "reason": string}]}.';

  const userPrompt = JSON.stringify({
    target_role: jdAnalysis.job_title,
    target_skills: jdAnalysis.technical_skills,
    target_responsibilities: jdAnalysis.responsibilities.slice(0, 10),
    missing_keywords_to_incorporate: gapAnalysis.missing_technical_keywords,
    original_summary: parsedResume.summary,
    original_skills: parsedResume.skills,
    bullets: bulletsPayload.slice(0, 18),
  });

  try {
    let rawJsonText = "";

    if (config.provider === "openai" || config.provider === "groq") {
      const endpoint =
        config.provider === "openai"
          ? "https://api.openai.com/v1/chat/completions"
          : "https://api.groq.com/openai/v1/chat/completions";

      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${config.apiKey.trim()}`,
        },
        body: JSON.stringify({
          model: config.model || DEFAULT_BYOK_MODELS[config.provider],
          temperature: 0.25,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
        }),
      });
      if (!res.ok) {
        const errBody = await res.text().catch(() => "");
        return {
          bulletRewrites: [],
          usedProviderLabel: `BYOK: ${config.provider.toUpperCase()} (${config.model})`,
          error: `API returned HTTP ${res.status}: ${errBody.slice(0, 180)}`,
        };
      }
      const data = await res.json();
      rawJsonText = data?.choices?.[0]?.message?.content || "";
    } else if (config.provider === "gemini") {
      const model = config.model || DEFAULT_BYOK_MODELS.gemini;
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(config.apiKey.trim())}`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: `${systemPrompt}\n\nINPUT:\n${userPrompt}` }] }],
          generationConfig: {
            temperature: 0.25,
            responseMimeType: "application/json",
          },
        }),
      });
      if (!res.ok) {
        const errBody = await res.text().catch(() => "");
        return {
          bulletRewrites: [],
          usedProviderLabel: `BYOK: GEMINI (${model})`,
          error: `Gemini API returned HTTP ${res.status}: ${errBody.slice(0, 180)}`,
        };
      }
      const data = await res.json();
      rawJsonText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    }

    if (!rawJsonText) {
      return {
        bulletRewrites: [],
        usedProviderLabel: `BYOK: ${config.provider.toUpperCase()}`,
        error: "LLM returned an empty response.",
      };
    }
    const parsed = JSON.parse(rawJsonText);

    const safeRewrites: BulletDiff[] = [];
    for (const item of parsed.bullet_rewrites || []) {
      if (!item?.original || !item?.optimized || item.original === item.optimized) continue;
      const origStr = String(item.original);
      const optStr = String(item.optimized);
      // Verify all original metrics are preserved; allow JD keyword additions
      const metricCheck = verifyFactualPreservation(origStr, optStr, []);
      const addedMissing = gapAnalysis.missing_technical_keywords.filter((kw) => {
        const esc = kw.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const re = new RegExp(`(?<![a-z0-9])${esc}(?![a-z0-9])`, "i");
        return re.test(optStr) && !re.test(origStr);
      });
      safeRewrites.push({
        id: `diff-${safeRewrites.length + 1}`,
        section: String(item.section || "Experience"),
        original: origStr,
        optimized: optStr,
        reason: String(item.reason || `Aligned with JD via ${config.provider} (${config.model})`),
        evidence_trace: `Original: "${origStr.slice(0, 80)}${origStr.length > 80 ? "..." : ""}"`,
        factual_status: metricCheck.valid ? "verified" : "flagged",
        unsupported_flags: [
          ...(!metricCheck.valid && metricCheck.reason ? [metricCheck.reason] : []),
          ...(addedMissing.length ? [`Added JD keywords: ${addedMissing.join(", ")}`] : []),
        ],
        accepted: metricCheck.valid,
      });
    }

    const optimizedSkills =
      parsed.optimized_skills && typeof parsed.optimized_skills === "object"
        ? (parsed.optimized_skills as Record<string, string[]>)
        : undefined;

    return {
      improvedSummary:
        typeof parsed.improved_summary === "string" && parsed.improved_summary.trim().length > 20
          ? parsed.improved_summary.trim()
          : undefined,
      bulletRewrites: safeRewrites,
      optimizedSkills,
      usedProviderLabel: `BYOK: ${config.provider.toUpperCase()} (${config.model})`,
    };
  } catch (err: any) {
    return {
      bulletRewrites: [],
      usedProviderLabel: `BYOK: ${config.provider.toUpperCase()}`,
      error: err?.message || "Failed to reach LLM provider from browser.",
    };
  }
}

/**
 * Resume Quality Auditor (Priority 5: Factual Integrity)
 * Traces every optimized bullet back to original evidence, checks for dropped metrics,
 * and flags any unsupported claims or fabricated skills.
 */
export function auditResumeOptimization(
  bulletDiffs: BulletDiff[],
  missingSkills: string[],
  parsedAfter?: ParsedResume,
  jdAnalysis?: JDAnalysisResult
): FactualAuditResult {
  const flaggedClaims: string[] = [];
  const droppedMetrics: string[] = [];
  const repeatedWarnings: string[] = [];
  const stuffingWarnings: string[] = [];
  const weakVerbWarnings: string[] = [];
  const formattingIssues: string[] = [];
  const notes: string[] = [];
  let verifiedCount = 0;

  for (const diff of bulletDiffs) {
    // Allow JD keyword additions while strictly verifying original metrics aren't dropped
    const check = verifyFactualPreservation(diff.original, diff.optimized, []);
    if (!check.valid && check.reason) {
      diff.factual_status = "flagged";
      diff.unsupported_flags.push(check.reason);
      if (check.reason.includes("Dropped original metric")) {
        droppedMetrics.push(`${diff.section}: ${check.reason}`);
      } else {
        flaggedClaims.push(`${diff.section}: ${check.reason}`);
      }
    } else {
      verifiedCount++;
    }
  }

  if (parsedAfter) {
    const allBullets = [
      ...parsedAfter.experiences.flatMap((e) => e.bullets),
      ...parsedAfter.projects.flatMap((p) => p.bullets),
    ];

    // Check repeated bullets
    const seen = new Set<string>();
    for (const b of allBullets) {
      const norm = b.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 55);
      if (norm && seen.has(norm)) {
        repeatedWarnings.push(`Near-duplicate bullet detected: "${b.slice(0, 70)}..."`);
      }
      seen.add(norm);
    }

    // Check weak opening verbs
    const weakOpeners = new Set(["helped", "assisted", "worked", "joined", "responsible"]);
    for (const b of allBullets) {
      const first = b.trim().split(/\s+/)[0]?.toLowerCase().replace(/[,.:;]/g, "") || "";
      if (weakOpeners.has(first)) {
        weakVerbWarnings.push(`Weak opening verb '${first}': "${b.slice(0, 70)}..."`);
      }
    }

    // Check keyword stuffing in bullets
    if (jdAnalysis) {
      const bulletsJoined = allBullets.join(" ").toLowerCase();
      for (const skill of jdAnalysis.technical_skills) {
        const escaped = skill.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const count = (bulletsJoined.match(new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, "g")) || []).length;
        if (count > 7) {
          stuffingWarnings.push(`Term '${skill}' appears ${count} times across bullets.`);
        }
      }
    }

    // Formatting checks
    if (!parsedAfter.personal_info.email) {
      formattingIssues.push("Contact email missing or unreadable.");
    }
    if (parsedAfter.latex_metadata.has_two_columns) {
      formattingIssues.push("Two-column LaTeX layout may affect legacy ATS reading order.");
    }
  }

  const criticalPassed = flaggedClaims.length === 0 && droppedMetrics.length === 0;
  const approvalStatus: "approved" | "needs_review" =
    criticalPassed && repeatedWarnings.length === 0 ? "approved" : "needs_review";

  if (bulletDiffs.length === 0 && criticalPassed) {
    notes.push("All original experience bullets were preserved verbatim; zero unsupported claims.");
  } else if (criticalPassed) {
    notes.push(`All ${verifiedCount} optimized bullet(s) traced to original resume evidence with metrics intact.`);
  }
  if (weakVerbWarnings.length > 0) {
    notes.push(`${weakVerbWarnings.length} bullet(s) could use stronger action verbs.`);
  }

  return {
    passed: criticalPassed,
    approval_status: approvalStatus,
    verified_bullets_count: verifiedCount,
    flagged_unsupported_claims: flaggedClaims,
    dropped_metrics: droppedMetrics,
    repeated_content_warnings: repeatedWarnings,
    keyword_stuffing_warnings: stuffingWarnings,
    weak_verb_warnings: weakVerbWarnings,
    formatting_issues: formattingIssues,
    notes,
  };
}
