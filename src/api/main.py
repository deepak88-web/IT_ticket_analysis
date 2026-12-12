"""HTTP API: the same functions the screen uses, for other systems to call.

Run from the project root:  uvicorn src.api.main:app --reload
Then open http://127.0.0.1:8000/docs to try the endpoints.
"""
import os

from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from openai import AuthenticationError, RateLimitError
from pydantic import BaseModel

from src.pipeline import analyze
from src.store import get_analysis, mttr_report, save_feedback
from src.data import load_tickets, taxonomy
from src.request_context import reset_request_api_key, set_request_api_key

app = FastAPI(title="IT Ticket Analysis Assistant")
frontend_origins = [
    origin.strip().rstrip("/")
    for origin in os.environ.get("FRONTEND_ORIGINS", "").split(",")
    if origin.strip()
]
if frontend_origins:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=frontend_origins,
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type", "X-OpenAI-API-Key"],
    )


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
def analyze_ticket(ticket: Ticket, x_openai_api_key: str = Header(..., alias="X-OpenAI-API-Key")) -> dict:
    """Analyze one ticket with the caller's key; the key is never saved with the ticket."""
    if not x_openai_api_key.strip():
        raise HTTPException(status_code=400, detail="Enter an OpenAI API key to run live analysis.")
    token = set_request_api_key(x_openai_api_key)
    try:
        return analyze(ticket.model_dump())
    except AuthenticationError:
        raise HTTPException(status_code=401, detail="OpenAI rejected this API key. Check that it is valid.")
    except RateLimitError:
        raise HTTPException(status_code=429, detail="OpenAI rate limit or account quota reached.")
    finally:
        reset_request_api_key(token)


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
