"""HTTP API: the same functions the screen uses, for other systems to call.

Run from the project root:  uvicorn src.api.main:app --reload
Then open http://127.0.0.1:8000/docs to try the endpoints.
"""
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

from src.pipeline import analyze
from src.store import get_analysis, mttr_report, save_feedback
from src.data import load_tickets, taxonomy

app = FastAPI(title="IT Ticket Analysis Assistant")


class Ticket(BaseModel):
    title: str
    description: str
    filters: dict = {}


class Feedback(BaseModel):
    analysis_id: int
    target: str          # "recommendation" or a ticket ID such as "INC00142"
    verdict: str         # "useful", "incorrect" or "unresolved"
    comment: str = ""


@app.get("/health", tags=["Health"])
def health_check() -> dict:
    """Returns the service status."""
    return {"status": "ok", "service": app.title}


@app.get("/filters", tags=["Assistant"])
def read_filters() -> dict:
    """Returns the dataset's allowed values for the ticket search filters."""
    return taxonomy(load_tickets())


@app.post("/analyze", tags=["Assistant"])
def analyze_ticket(ticket: Ticket) -> dict:
    """Take a new ticket. Returns labels, similar tickets, outcome and recommendation."""
    return analyze(ticket.model_dump())


@app.post("/feedback", tags=["Assistant"])
def give_feedback(feedback: Feedback) -> dict:
    """Save the analyst's verdict on a recommendation or on one similar ticket."""
    try:
        save_feedback(feedback.analysis_id, feedback.target, feedback.verdict, feedback.comment)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))
    return {"saved": True}


@app.get("/analysis/{analysis_id}", tags=["Audit"])
def read_analysis(analysis_id: int) -> dict:
    """Returns the full audit record of one analysis."""
    try:
        return get_analysis(analysis_id)
    except ValueError as error:
        raise HTTPException(status_code=404, detail=str(error))


@app.get("/mttr", tags=["Audit"])
def read_mttr() -> dict:
    """Returns the MTTR report: manual baseline against assisted time."""
    return mttr_report()
