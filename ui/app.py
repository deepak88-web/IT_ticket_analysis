import json
import sys
from pathlib import Path

import streamlit as st


PROJECT_ROOT = Path(__file__).resolve().parents[1]
UI_DIRECTORY = PROJECT_ROOT / "ui"
sys.path.insert(0, str(PROJECT_ROOT))
sys.path.insert(0, str(UI_DIRECTORY))

from components.input_form import create_ticket_form
from components.result_view import display_result
from src.llm import get_api_key


SAMPLE_FILES = {
    "Answered": UI_DIRECTORY / "sample_result.json",
    "Multiple paths": UI_DIRECTORY / "samples" / "multiple_paths.json",
    "Needs clarification": UI_DIRECTORY / "samples" / "needs_clarification.json",
    "Needs human review": UI_DIRECTORY / "samples" / "needs_human_review.json",
}
OUTCOMES = {"answered", "multiple_paths", "needs_clarification", "needs_human_review"}
LIVE_MODE = "Live analysis"
DEMO_MODE = "Demo (sample answers)"


# Check whether an OpenAI key is configured.
# Input: None.
# Output: True when OPENAI_API_KEY is set in .env or the environment.
def has_api_key():
    try:
        get_api_key()
    except RuntimeError:
        return False
    return True


# Turn the form's filters into the ones search() understands.
# Input: Filters from the form; dates come as {"created_at": {"from": ..., "to": ...}}.
# Output: The same filters, with the date range as date_from and date_to.
def search_filters(filters):
    filters = dict(filters or {})
    date_range = filters.pop("created_at", None) or {}
    if date_range.get("from"):
        filters["date_from"] = date_range["from"]
    if date_range.get("to"):
        filters["date_to"] = date_range["to"]
    return filters


# Run the real assistant on a ticket and save the audit record.
# Input: Ticket dictionary from the form.
# Output: Result dictionary (with analysis_id), or None after showing an error.
def analyze_live(ticket):
    from src.pipeline import analyze  # imported here so demo mode starts without the search libraries

    try:
        with st.spinner("Analysing: searching past tickets, reranking, checking evidence..."):
            return analyze({**ticket, "filters": search_filters(ticket["filters"])})
    except Exception as error:  # show any backend failure on screen instead of a stack trace
        st.error(f"The analysis failed: {error}. Check your OpenAI key and network, or switch to demo mode.")
        return None


# Load the chosen sample answer.
# Input: Ticket dictionary and the name of the sample.
# Output: Sample result dictionary with the ticket filled in, or None after showing an error.
def analyze_demo(ticket, sample_name):
    try:
        with SAMPLE_FILES[sample_name].open("r", encoding="utf-8") as file:
            result = json.load(file)
    except (OSError, json.JSONDecodeError) as error:
        st.error(f"Could not load the selected demo response: {error}")
        return None
    if not isinstance(result, dict) or result.get("outcome") not in OUTCOMES:
        st.error("The selected demo response has an invalid result format.")
        return None
    result["ticket"] = ticket
    return result


st.set_page_config(
    page_title="IT Ticket Analysis Assistant",
    page_icon="🎫",
    layout="wide",
    initial_sidebar_state="expanded",
)

key_found = has_api_key()

with st.sidebar:
    st.title("IT Ticket Assistant")
    st.caption("Evidence-backed IT support analysis")
    st.divider()
    st.page_link("pages/2_MTTR_Report.py", label="MTTR Report", icon="📊")
    st.divider()
    modes = [LIVE_MODE, DEMO_MODE] if key_found else [DEMO_MODE]
    mode = st.radio("Mode", modes)
    if not key_found:
        st.caption("No OpenAI key found, so only demo mode is available. Add OPENAI_API_KEY to .env for live analysis.")
    selected_sample = None
    if mode == DEMO_MODE:
        selected_sample = st.selectbox("Demo outcome", list(SAMPLE_FILES))

st.title("Intelligent IT Ticket Analysis Assistant")
st.write(
    "Submit an incident to explore classification, similar tickets, "
    "and evidence-backed resolution recommendations."
)
st.divider()

ticket = create_ticket_form()

# A new submission replaces the stored result. Keeping it in session_state means it
# stays on screen when a feedback button is clicked (every click reruns this script).
if ticket:
    result = analyze_live(ticket) if mode == LIVE_MODE else analyze_demo(ticket, selected_sample)
    st.session_state["result"] = result
    st.session_state["result_is_live"] = mode == LIVE_MODE

result = st.session_state.get("result")

if result:
    with st.expander("View submitted ticket (personal data masked in live mode)"):
        st.json(result.get("ticket", {}))
    st.divider()
    display_result(result)
    st.divider()
    if st.session_state.get("result_is_live"):
        st.caption(f"Saved to the audit record as analysis #{result.get('analysis_id')}. The analyst decides; nothing is changed automatically.")
    else:
        st.caption("This is a demonstration response from a sample file. Feedback is kept for this session only.")
elif not ticket:
    st.info("Enter a ticket title and description, then select Analyze Ticket.")
