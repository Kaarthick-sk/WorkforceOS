import logging
import os
from typing import List

from fastapi import Body, Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv

load_dotenv()

from auth import is_valid_secret
from models import RecommendRequest, AnalyzeRequest, ProjectSummaryRequest
from vector_store import build_index
from rag_engine import recommend_team, analyze_project_rag, summarize_project

logger = logging.getLogger(__name__)

app = FastAPI(
    title="Workforce RAG Service",
    description="RAG-powered API for workforce management using FAISS + SentenceTransformers",
    version="1.0.0"
)

allowed_origins = [
    origin.strip()
    for origin in os.getenv(
        "RAG_ALLOWED_ORIGINS",
        "http://localhost:3000,http://localhost:3001"
    ).split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "X-RAG-Secret"],
)


def require_rag_secret(x_rag_secret: str = Header(default=None, alias="X-RAG-Secret")):
    expected = os.getenv("RAG_SHARED_SECRET")
    if not expected:
        raise HTTPException(status_code=503, detail="RAG authentication is not configured")
    if not is_valid_secret(x_rag_secret, expected):
        raise HTTPException(status_code=401, detail="Unauthorized")


# In-memory employee store for RAG (populated from Node API on demand)
_employee_cache = []


@app.get("/")
def root():
    return {"message": "Workforce RAG Service is running.", "status": "healthy"}


@app.get("/health")
def health():
    return {"status": "RAG service running", "model": os.getenv("MODEL_NAME")}


@app.post("/load-employees", dependencies=[Depends(require_rag_secret)])
def load_employees(employees: List[dict] = Body(...)):
    """Load employees into FAISS index."""
    if len(employees) > 10000:
        raise HTTPException(status_code=413, detail="Too many employees")
    global _employee_cache
    _employee_cache = employees
    build_index(employees)
    return {"message": f"Loaded {len(employees)} employees into FAISS index."}


@app.post("/recommend-members", dependencies=[Depends(require_rag_secret)])
def recommend_members(request: RecommendRequest):
    """
    Recommend team members for a project based on requirements and deadline.
    Uses FAISS vector similarity search on employee embeddings.
    """
    try:
        if not _employee_cache:
            return {
                "recommended_members": [],
                "details": [],
                "message": "No employees loaded in RAG index. Please add employees first via /load-employees."
            }

        result = recommend_team(
            requirements=request.requirements,
            deadline=request.deadline or "",
            employee_statuses=request.employee_statuses or []
        )
        return result
    except Exception:
        logger.exception("RAG recommendation failed")
        raise HTTPException(status_code=500, detail="RAG recommendation failed")


@app.post("/analyze-project", dependencies=[Depends(require_rag_secret)])
def analyze_project(request: AnalyzeRequest):
    """Analyze a project and answer questions using RAG context retrieval."""
    try:
        logger.info("Projects received for analysis: %s", len(request.projects or []))
        result = analyze_project_rag(
            project_name=request.project_name or "",
            company=request.company or "",
            prob_statement=request.prob_statement or "",
            requirements=request.requirements or "",
            members=request.members or [],
            question=request.question or "What is the overview of this project?",
            all_projects=request.projects or [],
            status=request.status or "",
            member_details=request.member_details or [],
            deadline=request.deadline or "",
            assigned_date=request.assigned_date or "",
            created_at=request.created_at or "",
            workspace=bool(request.workspace)
        )
        return result
    except Exception:
        logger.exception("RAG analysis failed")
        raise HTTPException(status_code=500, detail="RAG analysis failed")


@app.post("/project-summary", dependencies=[Depends(require_rag_secret)])
def project_summary(request: ProjectSummaryRequest):
    """Generate a risk analysis summary for a project."""
    try:
        result = summarize_project(
            project_name=request.project_name or "",
            company=request.company or "",
            prob_statement=request.prob_statement or "",
            requirements=request.requirements or "",
            members=request.members or [],
            status=request.status or "Active"
        )
        return result
    except Exception:
        logger.exception("RAG summary failed")
        raise HTTPException(status_code=500, detail="RAG summary failed")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)
