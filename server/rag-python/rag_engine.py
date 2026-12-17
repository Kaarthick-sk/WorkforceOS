from vector_store import search_employees, encode_text, get_model
import numpy as np


def recommend_team(requirements: str, deadline: str, employee_statuses: list = None, top_k: int = 10) -> dict:
    """Use FAISS to find best-matched employees for project requirements with commitment filtering."""
    query = f"Project requirements: {requirements}. Deadline: {deadline}. Need skilled team members."

    # Get all potential matches from FAISS
    # We get more than top_k because we might filter some out
    matches = search_employees(query, top_k=50)

    if not matches:
        return {
            "recommended_members": [],
            "message": "No employees in the system yet. Please add employees first."
        }

    # Map employee status for quick lookup
    status_map = {s.name: s for s in employee_statuses} if employee_statuses else {}

    scored_matches = []
    for m in matches:
        name = m["name"]
        status = status_map.get(name)

        # PART 7.1: EXCLUDE employees who are TL in another active project
        if status and status.is_tl:
            continue

        # PART 8: availability_score
        # very_less -> 1.0, partial -> 0.5, full -> 0.1, none -> 1.0
        commitment = status.commitment if status else "none"
        availability_score = 1.0
        if commitment == "full":
            availability_score = 0.1
        elif commitment == "partial":
            availability_score = 0.5
        elif commitment == "very_less":
            availability_score = 1.0

        # PART 8: final score calculation
        # score = skill_match * 0.5 + experience * 0.2 + availability_score * 0.3
        # m["score"] from vector_store is the skill_match (cosine similarity/inverse distance)
        skill_match = m["score"]
        experience_normalized = min(m["experience"] / 15.0, 1.0)  # Normalize experience up to 15 years

        final_score = (skill_match * 0.5) + (experience_normalized * 0.2) + (availability_score * 0.3)
        m["final_score"] = final_score
        scored_matches.append(m)

    # Sort by final score descending
    scored_matches.sort(key=lambda x: x["final_score"], reverse=True)
    top_matches = scored_matches[:top_k]

    member_names = [m["name"] for m in top_matches]
    return {
        "recommended_members": member_names,
        "details": top_matches,
        "message": f"RAG recommended {len(member_names)} team members based on skills, experience, and availability."
    }


def analyze_project_rag(project_name: str, company: str, prob_statement: str,
                         requirements: str, members: list, question: str, all_projects: list = None,
                         status: str = "", member_details: list = None, deadline: str = "",
                         assigned_date: str = "", created_at: str = "",
                         workspace: bool = False) -> dict:
    """Retrieve relevant context and generate analysis response."""
    context_parts = []
    all_projects = all_projects or []
    member_details = member_details or []

    if workspace:
        result = generate_workspace_response(question, all_projects)
        return {
            "question": question,
            "type": result.get("type", "text"),
            "response": result.get("message", ""),
            "chart": result.get("chart"),
            "chartType": result.get("chartType"),
            "title": result.get("title"),
            "data": result.get("data"),
            "context_used": _workspace_context_summary(all_projects)
        }

    if project_name:
        context_parts.append(f"Project: {project_name}")
    if company:
        context_parts.append(f"Company: {company}")
    if status:
        context_parts.append(f"Status: {status}")
    if deadline:
        context_parts.append(f"Deadline: {deadline}")
    if assigned_date:
        context_parts.append(f"Assigned date: {assigned_date}")
    if created_at:
        context_parts.append(f"Created: {created_at}")
    if prob_statement:
        context_parts.append(f"Problem Statement: {prob_statement}")
    if requirements:
        context_parts.append(f"Requirements: {requirements}")
    if members:
        context_parts.append(f"Team Members: {', '.join(members)}")
    if member_details:
        assignments = ", ".join([
            f"{m.get('name', 'Unknown')} ({_assignment_label(m)})"
            for m in member_details if m.get('name')
        ])
        if assignments:
            context_parts.append(f"Assignments: {assignments}")

    context = ". ".join(context_parts)

    # Do not pull employees from unrelated projects into project-specific answers.
    # The assigned roster passed by the Node API is the only team source of truth.

    # Generate rule-based intelligent response
    result = generate_analysis_response(
        question,
        context,
        project_name,
        prob_statement,
        requirements,
        members,
        all_projects,
        status,
        member_details,
        company=company,
        deadline=deadline,
        assigned_date=assigned_date,
        created_at=created_at
    )

    return {
        "question": question,
        "type": result.get("type", "text"),
        "response": result.get("message", ""),
        "chart": result.get("chart"),
        "chartType": result.get("chartType"),
        "title": result.get("title"),
        "data": result.get("data"),
        "context_used": context[:500] + "..." if len(context) > 500 else context
    }


def generate_chart_data(query: str, projects: list) -> dict:
    """Analyze query and return aggregated counts for charts from fresh project data."""
    q_lower = query.lower()
    print(f"Generating chart data from {len(projects)} projects")
    
    # 1. Projects by Language/Technology (Logic from Part 4)
    if any(w in q_lower for w in ["language", "tech", "node", "react", "python"]):
        result = {}
        for project in projects:
            # Check for 'technology' field or fallback to parsing 'requirements'
            tech = project.get("technology")
            if not tech:
                # Fallback: try to find common techs in requirements
                reqs = (project.get("requirements") or "").lower()
                tech = "Other"
                for t in ["react", "node", "python", "java", "swift", "flutter", "angular", "vue"]:
                    if t in reqs:
                        tech = t.capitalize()
                        break
            
            result[tech] = result.get(tech, 0) + 1
            
        return {
            "type": "chart",
            "chartType": "bar",
            "title": "Projects by Technology",
            "data": [{"label": k, "value": v} for k, v in result.items()]
        }

    # 2. Projects by Status
    if "status" in q_lower or "ongoing" in q_lower or "complete" in q_lower:
        result = {}
        for p in projects:
            status = p.get("status", "Unknown")
            result[status] = result.get(status, 0) + 1
        return {
            "type": "chart",
            "chartType": "pie",
            "title": "Projects by Status",
            "data": [{"label": k, "value": v} for k, v in result.items()]
        }

    # 3. Projects per Company
    if "company" in q_lower or "client" in q_lower:
        result = {}
        for p in projects:
            comp = p.get("company", "Other")
            result[comp] = result.get(comp, 0) + 1
        return {
            "type": "chart",
            "chartType": "bar",
            "title": "Projects per client",
            "data": [{"label": k, "value": v} for k, v in result.items()]
        }
    
    # Default: Distribution of team sizes
    result = {"Small (<3)": 0, "Medium (3-5)": 0, "Large (>5)": 0}
    for p in projects:
        size = len(p.get("members") or [])
        if size < 3: result["Small (<3)"] += 1
        elif size <= 5: result["Medium (3-5)"] += 1
        else: result["Large (>5)"] += 1
    return {
        "type": "chart",
        "chartType": "pie",
        "title": "Team Size Distribution",
        "data": [{"label": k, "value": v} for k, v in result.items()]
    }


def _assignment_label(member):
    role_label = "Team Lead" if member.get("role") == "TL" else "Team member"
    parts = [role_label]
    designation = member.get("designation") or ""
    if designation:
        parts.append(designation)
    commitment = member.get("commitment")
    if commitment:
        parts.append(f"commitment: {commitment}")
    priority = member.get("priority")
    if priority not in (None, ""):
        parts.append(f"priority: {priority}")
    return "; ".join(parts)


def _project_title(project: dict) -> str:
    return str(project.get("project") or project.get("project_name") or "Unnamed project")


def _project_members(project: dict) -> list:
    members = []
    for member in project.get("members") or []:
        if isinstance(member, str) and member.strip():
            members.append(member.strip())
        elif isinstance(member, dict) and member.get("name"):
            members.append(str(member["name"]))
    return members


def _project_status(project: dict) -> str:
    return str(project.get("status") or "not specified")


def _project_deadline(project: dict) -> str:
    return str(project.get("deadline") or project.get("period_alloted") or "not specified")


def _project_gaps(project: dict) -> list:
    gaps = []
    if not str(project.get("requirements") or "").strip():
        gaps.append("requirements")
    if not str(project.get("prob_statement") or "").strip():
        gaps.append("problem statement")
    if _project_deadline(project) == "not specified":
        gaps.append("deadline/period")
    if len(_project_members(project)) < 3:
        gaps.append("team size below 3")
    if _project_status(project).lower() in ("on hold", "cancelled"):
        gaps.append("status: " + _project_status(project))
    return gaps


def _project_risk(project: dict) -> dict:
    team_size = len(_project_members(project))
    level = "High" if team_size < 2 else ("Medium" if team_size < 4 else "Low")
    rank = {"High": 3, "Medium": 2, "Low": 1}[level]
    gaps = _project_gaps(project)
    return {
        "name": _project_title(project),
        "status": _project_status(project),
        "deadline": _project_deadline(project),
        "team_size": team_size,
        "level": level,
        "rank": rank,
        "gaps": gaps,
        "score": rank * 10 + len(gaps),
        "critical": rank == 3 or _project_status(project).lower() in ("on hold", "cancelled")
                    or not str(project.get("requirements") or "").strip()
    }


def _workspace_context_summary(projects: list) -> str:
    if not projects:
        return "No assigned projects were provided."
    return "; ".join([
        f"{_project_title(p)} (status: {_project_status(p)}, risk: {_project_risk(p)['level']})"
        for p in projects
    ])


def _named_project(question: str, projects: list):
    lowered = (question or "").lower()
    matches = [
        p for p in projects
        if _project_title(p) and _project_title(p).lower() in lowered
    ]
    return max(matches, key=lambda p: len(_project_title(p))) if matches else None


def _project_line(project: dict) -> str:
    risk = _project_risk(project)
    gaps = ", ".join(risk["gaps"]) if risk["gaps"] else "none recorded"
    return (
        f"• **{risk['name']}** — status: {risk['status']}; team: {risk['team_size']} member(s); "
        f"risk: {risk['level']}; gaps: {gaps}"
    )


def _risk_lines(projects: list) -> str:
    return "\n".join([_project_line(p) for p in projects])


def generate_workspace_response(question: str, projects: list) -> dict:
    """Answer a TL workspace question using only the assigned projects supplied by Node."""
    q_lower = question.lower() if question else ""

    if not projects:
        return {
            "type": "text",
            "message": "No projects are assigned to your Team Lead account, so there is nothing to analyze yet."
        }

    if any(word in q_lower for word in ["chart", "graph", "distribution"]):
        chart_info = generate_chart_data(question, projects)
        return {
            "type": "mixed",
            "message": f"Sure! Here is the {chart_info['title'].lower()} for your assigned projects.",
            "chart": chart_info
        }

    selected = _named_project(question, projects)
    if selected:
        name = _project_title(selected)
        risk = _project_risk(selected)
        members = _project_members(selected)
        if any(word in q_lower for word in ["risk", "brief", "challenge", "issue"]):
            reasons = ", ".join(risk["gaps"]) if risk["gaps"] else "no missing saved fields"
            return {
                "type": "text",
                "message": (
                    f"**Risk Brief — {name}:**\n\n"
                    f"• Saved status: **{risk['status']}**\n"
                    f"• Deadline / period: {risk['deadline']}\n"
                    f"• Team size: {risk['team_size']} member(s)\n"
                    f"• Risk level: **{risk['level']}** (existing rule: <2 High, <4 Medium, otherwise Low)\n"
                    f"• Recorded gaps: {reasons}\n\n"
                    f"This brief uses only the saved record for {name}."
                )
            }
        if any(word in q_lower for word in ["who", "team", "member", "working"]):
            team = ", ".join(members) if members else "no team members saved"
            return {
                "type": "text",
                "message": f"**{name} assigned team:** {team}. Only this project's saved roster is shown."
            }
        return {
            "type": "text",
            "message": (
                f"**{name}:** status {risk['status']}; deadline {risk['deadline']}; "
                f"{risk['team_size']} member(s); risk {risk['level']}. "
                f"Requirements on record: {str(selected.get('requirements') or 'not specified')[:180]}."
            )
        }

    active = [p for p in projects if _project_status(p).strip().lower() == "active"]
    risks = [_project_risk(p) for p in projects]
    highest = max(risks, key=lambda r: (r["score"], r["name"]))
    critical = [r for r in risks if r["critical"]]
    attention = sorted(risks, key=lambda r: (-r["score"], r["name"]))
    without_requirements = [r for r in risks if "requirements" in r["gaps"]]

    if "active" in q_lower and any(w in q_lower for w in ["how many", "count", "number"]):
        return {
            "type": "text",
            "message": (
                f"You have **{len(active)}** active project(s). "
                "Active means the saved status is exactly \"Active\". "
                + ("Active project(s): " + ", ".join(_project_title(p) for p in active) + "."
                   if active else "No project currently has that status.")
            )
        }

    if "which" in q_lower and "active" in q_lower:
        names = ", ".join(_project_title(p) for p in active) if active else "none"
        return {
            "type": "text",
            "message": f"Active projects: **{names}**. Active means the saved status is exactly \"Active\"."
        }

    if any(w in q_lower for w in ["list", "all my projects", "my projects"]) and not any(
        w in q_lower for w in ["risk", "compare", "attention", "issue"]
    ):
        return {
            "type": "text",
            "message": (
                "**Your assigned projects:**\n\n"
                + "\n".join([f"• **{_project_title(p)}** — status: {_project_status(p)}" for p in projects])
                + f"\n\nTotal: {len(projects)} project(s); {len(active)} active."
            )
        }

    if any(w in q_lower for w in ["highest risk", "most risk", "riskiest"]):
        return {
            "type": "text",
            "message": (
                f"**Highest risk:** {highest['name']} — **{highest['level']}** risk. "
                f"Saved status: {highest['status']}; team: {highest['team_size']} member(s); "
                f"gaps: {', '.join(highest['gaps']) if highest['gaps'] else 'none recorded'}. "
                "Risk level follows the existing team-size rule: <2 High, <4 Medium, otherwise Low."
            )
        }

    if any(w in q_lower for w in ["critical", "immediate attention", "need attention", "needs attention"]):
        if not critical:
            return {
                "type": "text",
                "message": (
                    "No project meets the critical-risk rules: fewer than 2 team members, "
                    "On Hold/Cancelled status, or no saved requirements."
                )
            }
        return {
            "type": "text",
            "message": (
                "**Projects needing attention:**\n\n"
                + _risk_lines([p for p in projects if _project_risk(p)["critical"]])
                + "\n\nRanked by saved status, team size, and missing record fields only."
            )
        }

    if "risk" in q_lower and any(w in q_lower for w in ["summar", "across", "all", "overview"]):
        return {
            "type": "text",
            "message": (
                "**Risk summary across your assigned projects:**\n\n"
                + _risk_lines(projects)
                + f"\n\nHighest risk: **{highest['name']} ({highest['level']})**. "
                "Risk level uses the existing team-size rule; gaps come from saved fields only."
            )
        }

    if "compare" in q_lower and "risk" in q_lower:
        return {
            "type": "text",
            "message": (
                "**Risk comparison:**\n\n"
                + "\n".join([
                    f"• **{r['name']}** — {r['level']}; status {r['status']}; "
                    f"{r['team_size']} member(s); gaps: {', '.join(r['gaps']) if r['gaps'] else 'none'}"
                    for r in attention
                ])
                + "\n\nRanked using the existing team-size risk rule and saved record gaps."
            )
        }

    if "unresolved" in q_lower or any(w in q_lower for w in ["issue", "issues"]):
        most = attention[0]
        return {
            "type": "text",
            "message": (
                "There is no issue tracker in the project records, so I can only report gaps in the saved data. "
                f"**{most['name']}** has the most recorded gaps ({len(most['gaps'])}): "
                f"{', '.join(most['gaps']) if most['gaps'] else 'none'}."
            )
        }

    if "pending requirement" in q_lower or any(
        w in q_lower for w in ["requirements pending", "pending requirements", "missing requirements"]
    ):
        if not without_requirements:
            return {"type": "text", "message": "Every assigned project has requirements saved in its record."}
        return {
            "type": "text",
            "message": (
                "**Projects with no requirements saved:**\n\n"
                + "\n".join([f"• **{r['name']}** — status: {r['status']}" for r in without_requirements])
                + "\n\nI cannot infer whether saved requirements are complete without an issue tracker."
            )
        }

    if any(w in q_lower for w in ["overview", "summar", "tell me about", "how many"]):
        return {
            "type": "text",
            "message": (
                "**Your project workspace:**\n\n"
                + _risk_lines(projects)
                + f"\n\nTotal: {len(projects)} project(s); {len(active)} active. "
                f"Highest risk: {highest['name']} ({highest['level']})."
            )
        }

    return {
        "type": "text",
        "message": (
            "I can answer portfolio questions from your assigned projects: counts, active projects, "
            "risk summaries, comparisons, and individual project briefs. "
            f"You have {len(projects)} assigned project(s). Try 'Which project has the highest risk?' "
            "or name a specific project."
        )
    }


def generate_analysis_response(question: str, context: str, project_name: str,
                                 prob_statement: str, requirements: str, members: list,
                                 all_projects: list = None, status: str = "",
                                 member_details: list = None, company: str = "",
                                 deadline: str = "", assigned_date: str = "",
                                 created_at: str = "") -> dict:
    """Answer using only the project context supplied by the Node API."""
    q_lower = question.lower() if question else ""
    all_projects = all_projects or []
    member_details = member_details or []
    status = status or "not specified"
    deadline = deadline or "not specified"
    assignments = [m for m in member_details if m.get("name")]

    # Intent Detection for Visualization
    if any(word in q_lower for word in ["chart", "graph", "distribution", "compare"]):
        chart_info = generate_chart_data(question, all_projects)
        return {
            "type": "mixed",
            "message": f"Sure! Here is the {chart_info['title'].lower()} for the selected project’s saved data.",
            "chart": chart_info
        }

    if any(word in q_lower for word in ["risk", "challenge", "problem", "issue"]):
        return {
            "type": "text",
            "message": (
                f"**Risk Analysis for {project_name}:**\n\n"
                f"**Current status**: {status}\n"
                f"**Deadline / period**: {deadline}\n"
                f"**Team size**: {len(members)} member(s)\n\n"
                f"Based on the saved problem statement — *{prob_statement or 'not specified'}* — and "
                f"requirements — *{requirements[:140] or 'not specified'}* — the areas to monitor are:\n\n"
                f"• **Delivery**: confirm milestones against the stated deadline and current status.\n"
                f"• **Staffing**: verify that assigned commitments cover the saved requirements.\n"
                f"• **Scope**: keep the problem statement and requirements baselined; review changes explicitly.\n\n"
                f"**Recommended next step**: review the assignment list in this project view and confirm ownership of each requirement."
            )
        }
    if any(word in q_lower for word in ["responsib", "dut", "role"]):
        if assignments:
            lines = "\n".join([
                f"• **{m['name']}** — {_assignment_label(m)}."
                for m in assignments
            ])
            return {
                "type": "text",
                "message": (
                    f"**Project Responsibilities — {project_name}:**\n\n{lines}\n\n"
                    f"Responsibility is represented by the assignment role, designation, commitment, and "
                    f"priority stored for this project. Contact details and unrelated employees are not included."
                )
            }
        return {"type": "text", "message": f"No assignment details are stored for {project_name}."}

    if any(word in q_lower for word in ["team", "member", "who", "working"]):
        if assignments:
            lines = "\n".join([f"• **{m['name']}** — {_assignment_label(m)}." for m in assignments])
            return {
                "type": "text",
                "message": (
                    f"**Assigned team for {project_name}:**\n\n{lines}\n\n"
                    f"Only employees assigned to this project are listed."
                )
            }
        if members:
            return {
                "type": "text",
                "message": (
                    f"**Assigned team for {project_name}:** {', '.join(members)}. "
                    f"Only employees assigned to this project are listed."
                )
            }
        return {
            "type": "text",
            "message": f"No team members are assigned to {project_name} in the saved project record."
        }
    if any(word in q_lower for word in ["progress", "status", "complete", "done"]):
        return {
            "type": "text",
            "message": (
                f"**Status for {project_name}:**\n\n"
                f"Current status: **{status}**.\n"
                f"Created: {created_at or 'not specified'}. Assigned date: {assigned_date or 'not specified'}.\n"
                f"Deadline / period: {deadline}.\n"
                f"Assigned team: {len(members)} member(s).\n\n"
                f"Requirements on record: {requirements[:180] if requirements else 'not specified'}."
            )
        }
    if any(word in q_lower for word in ["summar", "overview", "tell me about"]):
        team_lines = "\n".join(
            [f"• **{m['name']}** — {_assignment_label(m)}." for m in assignments]
        ) or "• No team assignments stored."
        return {
            "type": "text",
            "message": (
                f"**Project Summary — {project_name}:**\n\n"
                f"**Client**: {company or 'not specified'}\n"
                f"**Status**: {status}\n"
                f"**Created**: {created_at or 'not specified'}\n"
                f"**Assigned date**: {assigned_date or 'not specified'}\n"
                f"**Deadline / period**: {deadline}\n"
                f"**Problem statement**: {prob_statement or 'not specified'}\n"
                f"**Requirements**: {requirements or 'not specified'}\n\n"
                f"**Assigned team**:\n{team_lines}\n\n"
                f"This summary uses only the saved record for {project_name}."
            )
        }

    if any(word in q_lower for word in ["attention", "focus", "priority", "concern"]):
        concerns = []
        if status.lower() in ["on hold", "cancelled"]:
            concerns.append(f"Resolve the current **{status}** status before resuming delivery.")
        if len(members) < 3:
            concerns.append("Confirm whether the current team size is sufficient for the saved requirements.")
        if deadline == "not specified":
            concerns.append("Add a clear deadline or period so progress can be measured.")
        if not requirements:
            concerns.append("Capture detailed requirements and acceptance criteria.")
        if not concerns:
            concerns.append("Maintain regular reviews against the saved requirements and deadline.")
        return {
            "type": "text",
            "message": (
                f"**Areas Needing Attention — {project_name}:**\n\n"
                + "\n".join([f"• {item}" for item in concerns])
                + f"\n\nCurrent status: {status}. Team size: {len(members)} member(s)."
            )
        }

    if any(word in q_lower for word in ["recommend", "suggest", "improve", "better"]):
        return {
            "type": "text",
            "message": (
                f"**Recommendations for {project_name}:**\n\n"
                f"• Confirm acceptance criteria for: {requirements[:120] if requirements else 'the saved requirements'}.\n"
                f"• Review the {len(members)}-member assignment list and confirm ownership of each area.\n"
                f"• Track milestones against deadline: {deadline}.\n"
                f"• Document decisions and keep the problem statement up to date."
            )
        }

    return {
        "type": "text",
        "message": (
            f"**Project Analysis — {project_name}:**\n\n"
            f"**Client**: {company or 'not specified'}\n"
            f"**Status**: {status}\n"
            f"**Problem**: {prob_statement[:200] if prob_statement else 'Not specified'}\n"
            f"**Team Size**: {len(members)} member(s)\n"
            f"**Requirements Summary**: {requirements[:150] if requirements else 'Not specified'}\n\n"
            f"Ask about who is assigned, responsibilities, status, risks, a summary, or areas needing attention. "
            f"Answers use only this project’s saved context."
        )
    }


def summarize_project(project_name: str, company: str, prob_statement: str,
                       requirements: str, members: list, status: str) -> dict:
    """Generate a risk and summary analysis for the project."""
    risk_level = "High" if len(members) < 2 else ("Medium" if len(members) < 4 else "Low")
    risk_color = {"High": "🔴", "Medium": "🟡", "Low": "🟢"}[risk_level]

    summary = (
        f"**{risk_color} Project Risk Analysis — {project_name}**\n\n"
        f"**Client**: {company} | **Status**: {status}\n\n"
        f"**Problem Scope**: {prob_statement[:200] if prob_statement else 'Not defined'}...\n\n"
        f"**Risk Level**: {risk_level}\n"
        f"**Team Strength**: {len(members)} member(s) — "
        f"{'Understaffed, consider adding more members.' if len(members) < 3 else 'Adequately staffed.'}\n\n"
        f"**Key Requirements**: {requirements[:150] if requirements else 'Not specified'}...\n\n"
        f"**Recommendations**:\n"
        f"• {'⚠️ Urgently expand the team' if risk_level == 'High' else '✅ Maintain current team composition'}\n"
        f"• Ensure daily syncs and clear deliverables\n"
        f"• Track milestones against the project deadline"
    )

    return {
        "summary": summary,
        "risk_level": risk_level,
        "team_size": len(members),
        "status": status
    }
