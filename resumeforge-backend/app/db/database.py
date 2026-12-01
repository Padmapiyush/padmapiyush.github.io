from __future__ import annotations

import json
import sqlite3
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from app.core.config import settings


def _get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(str(settings.db_file_path))
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    conn = _get_conn()
    try:
        cur = conn.cursor()
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS projects (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                company_name TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS resume_versions (
                id TEXT PRIMARY KEY,
                project_id TEXT NOT NULL,
                version_number INTEGER NOT NULL,
                job_title TEXT NOT NULL,
                company_name TEXT,
                jd_text TEXT NOT NULL,
                original_latex TEXT NOT NULL,
                optimized_latex TEXT NOT NULL,
                pdf_path TEXT,
                latex_path TEXT,
                jd_analysis_json TEXT NOT NULL,
                ats_before_json TEXT NOT NULL,
                ats_after_json TEXT NOT NULL,
                gap_analysis_json TEXT NOT NULL,
                modification_history_json TEXT NOT NULL,
                compiler_used TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (project_id) REFERENCES projects(id)
            )
            """
        )
        conn.commit()
    finally:
        conn.close()


def save_project_and_version(
    *,
    project_id: str,
    version_id: str,
    job_title: str,
    company_name: Optional[str],
    jd_text: str,
    original_latex: str,
    optimized_latex: str,
    pdf_path: str,
    latex_path: str,
    jd_analysis: Dict[str, Any],
    ats_before: Dict[str, Any],
    ats_after: Dict[str, Any],
    gap_analysis: Dict[str, Any],
    modification_history: List[str],
    compiler_used: str,
) -> int:
    init_db()
    now = datetime.now(timezone.utc).isoformat()
    conn = _get_conn()
    try:
        cur = conn.cursor()
        existing = cur.execute("SELECT id FROM projects WHERE id = ?", (project_id,)).fetchone()
        if existing:
            cur.execute(
                "UPDATE projects SET title = ?, company_name = ?, updated_at = ? WHERE id = ?",
                (job_title, company_name, now, project_id),
            )
        else:
            cur.execute(
                "INSERT INTO projects (id, title, company_name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
                (project_id, job_title, company_name, now, now),
            )

        max_ver_row = cur.execute(
            "SELECT COALESCE(MAX(version_number), 0) AS max_v FROM resume_versions WHERE project_id = ?",
            (project_id,),
        ).fetchone()
        version_number = int(max_ver_row["max_v"]) + 1

        cur.execute(
            """
            INSERT INTO resume_versions (
                id, project_id, version_number, job_title, company_name,
                jd_text, original_latex, optimized_latex, pdf_path, latex_path,
                jd_analysis_json, ats_before_json, ats_after_json, gap_analysis_json,
                modification_history_json, compiler_used, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                version_id,
                project_id,
                version_number,
                job_title,
                company_name,
                jd_text,
                original_latex,
                optimized_latex,
                pdf_path,
                latex_path,
                json.dumps(jd_analysis),
                json.dumps(ats_before),
                json.dumps(ats_after),
                json.dumps(gap_analysis),
                json.dumps(modification_history),
                compiler_used,
                now,
            ),
        )
        conn.commit()
        return version_number
    finally:
        conn.close()


def get_project_versions(project_id: str) -> List[Dict[str, Any]]:
    init_db()
    conn = _get_conn()
    try:
        rows = conn.execute(
            """
            SELECT * FROM resume_versions
            WHERE project_id = ?
            ORDER BY version_number DESC
            """,
            (project_id,),
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


def get_version_or_project_latest(identifier: str) -> Optional[Dict[str, Any]]:
    init_db()
    conn = _get_conn()
    try:
        row = conn.execute(
            "SELECT * FROM resume_versions WHERE id = ?",
            (identifier,),
        ).fetchone()
        if row:
            return dict(row)
        row = conn.execute(
            """
            SELECT * FROM resume_versions
            WHERE project_id = ?
            ORDER BY version_number DESC
            LIMIT 1
            """,
            (identifier,),
        ).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def update_version_compiled_artifacts(
    version_id: str,
    optimized_latex: str,
    pdf_path: str,
    latex_path: str,
    compiler_used: str,
    ats_after: Optional[Dict[str, Any]] = None,
) -> None:
    init_db()
    conn = _get_conn()
    try:
        if ats_after is not None:
            conn.execute(
                """
                UPDATE resume_versions
                SET optimized_latex = ?, pdf_path = ?, latex_path = ?, compiler_used = ?, ats_after_json = ?
                WHERE id = ?
                """,
                (optimized_latex, pdf_path, latex_path, compiler_used, json.dumps(ats_after), version_id),
            )
        else:
            conn.execute(
                """
                UPDATE resume_versions
                SET optimized_latex = ?, pdf_path = ?, latex_path = ?, compiler_used = ?
                WHERE id = ?
                """,
                (optimized_latex, pdf_path, latex_path, compiler_used, version_id),
            )
        conn.commit()
    finally:
        conn.close()


def get_dashboard_stats() -> Dict[str, Any]:
    init_db()
    conn = _get_conn()
    try:
        versions = conn.execute(
            "SELECT * FROM resume_versions ORDER BY created_at DESC LIMIT 20"
        ).fetchall()
        projects = conn.execute(
            "SELECT * FROM projects ORDER BY updated_at DESC LIMIT 10"
        ).fetchall()

        total = conn.execute("SELECT COUNT(*) AS cnt FROM resume_versions").fetchone()["cnt"]
        recent_versions = []
        ats_scores: List[float] = []
        jd_scores: List[float] = []

        for r in versions:
            ats_after = json.loads(r["ats_after_json"])
            jd_score = float(ats_after.get("jd_alignment_score", 0.0))
            ats_score = float(ats_after.get("ats_compatibility_score", 0.0))
            ats_scores.append(ats_score)
            jd_scores.append(jd_score)
            recent_versions.append(
                {
                    "version_id": r["id"],
                    "project_id": r["project_id"],
                    "version_number": r["version_number"],
                    "job_title": r["job_title"],
                    "company_name": r["company_name"],
                    "jd_alignment_score": jd_score,
                    "ats_compatibility_score": ats_score,
                    "compiler_used": r["compiler_used"],
                    "created_at": r["created_at"],
                    "modification_history": json.loads(r["modification_history_json"]),
                }
            )

        recent_projects = []
        for p in projects:
            p_versions = conn.execute(
                "SELECT * FROM resume_versions WHERE project_id = ? ORDER BY version_number DESC",
                (p["id"],),
            ).fetchall()
            if not p_versions:
                continue
            latest = p_versions[0]
            ats_after = json.loads(latest["ats_after_json"])
            recent_projects.append(
                {
                    "project_id": p["id"],
                    "title": p["title"],
                    "company_name": p["company_name"],
                    "latest_version_id": latest["id"],
                    "version_count": len(p_versions),
                    "latest_jd_score": float(ats_after.get("jd_alignment_score", 0.0)),
                    "latest_ats_score": float(ats_after.get("ats_compatibility_score", 0.0)),
                    "updated_at": p["updated_at"],
                }
            )

        avg_ats = round(sum(ats_scores) / len(ats_scores), 1) if ats_scores else 0.0
        avg_jd = round(sum(jd_scores) / len(jd_scores), 1) if jd_scores else 0.0

        return {
            "total_resumes_optimized": int(total),
            "average_ats_score": avg_ats,
            "average_jd_score": avg_jd,
            "recent_projects": recent_projects,
            "recent_versions": recent_versions,
        }
    finally:
        conn.close()
