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
                         assigned_date: str = "", created_at: str = "") -> dict:
    """Retrieve relevant context and generate analysis response."""
    context_parts = []
    all_projects = all_projects or []
    member_details = member_details or []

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
