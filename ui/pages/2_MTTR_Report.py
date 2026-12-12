import sqlite3
import sys
from pathlib import Path

import streamlit as st


PROJECT_ROOT = Path(__file__).resolve().parents[2]
UI_DIRECTORY = PROJECT_ROOT / "ui"
sys.path.insert(0, str(PROJECT_ROOT))
sys.path.insert(0, str(UI_DIRECTORY))

from components.metrics import display_mttr_report
from src.store import mttr_report


st.set_page_config(page_title="MTTR Report", page_icon="📊", layout="wide")
st.title("MTTR Performance Dashboard")
st.write("Manual resolution times from the ticket history, compared with time to a decision when the assistant is used.")
st.divider()

try:
    display_mttr_report(mttr_report())
except (OSError, ValueError, sqlite3.Error) as error:
    st.error(f"Unable to load the MTTR report: {error}")
