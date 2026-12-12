"""Tests for the Streamlit screen, run with Streamlit's AppTest (no browser, no API key).

The pipeline is faked where a test needs live mode, and every test uses its own database.
"""
import copy
import sqlite3
from pathlib import Path

import pytest
from streamlit.testing.v1 import AppTest

import src.pipeline
from src import store
from src.store import SAMPLE_RESULT

ROOT = Path(__file__).resolve().parent.parent
APP = str(ROOT / "ui" / "app.py")
MTTR_PAGE = str(ROOT / "ui" / "pages" / "2_MTTR_Report.py")
TIMEOUT = 60


@pytest.fixture(autouse=True)
def fresh_database(tmp_path, monkeypatch):
    """Points the store at an empty database file for every test."""
    monkeypatch.setattr(store, "DB_FILE", tmp_path / "ui_test.db")


def submit(app: AppTest, title: str, description: str) -> AppTest:
    """Takes a running app; fills in the ticket form and presses Analyze Ticket.
    Returns the app after the rerun."""
    app.text_input[0].input(title)
    app.text_area[0].input(description)
    next(b for b in app.button if b.label == "Analyze Ticket").click()
    return app.run()


def click(app: AppTest, key: str) -> AppTest:
    """Takes a running app and a button key; clicks it.
    Returns the app after the rerun."""
    next(b for b in app.button if b.key == key).click()
    return app.run()


def test_demo_mode_without_key_shows_a_sample_and_keeps_it_after_feedback(monkeypatch):
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    app = AppTest.from_file(APP, default_timeout=TIMEOUT).run()
    assert [r.value for r in app.radio] == ["Demo (sample answers)"]

    app = submit(app, "MFA push not arriving", "No notification on my phone")
    assert any("Recommendation available" in s.value for s in app.success)

    app = click(app, "recommendation_useful")
    assert any("demo session" in s.value for s in app.success)
    assert any("Resolution Path 1" in m.value for m in app.markdown)  # the result is still on screen


def test_live_mode_calls_analyze_with_search_filters(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "test-key")
    received = []

    def fake_analyze(ticket):
        received.append(ticket)
        result = copy.deepcopy(SAMPLE_RESULT)
        result["analysis_id"] = store.save_analysis(result)
        return result

    monkeypatch.setattr(src.pipeline, "analyze", fake_analyze)
    app = AppTest.from_file(APP, default_timeout=TIMEOUT).run()
    assert app.radio[0].value == "Live analysis"

    app = submit(app, "VPN drops in hotel", "SAP disconnects every few minutes")
    assert received and received[0]["title"] == "VPN drops in hotel"
    assert "created_at" not in received[0]["filters"]
    assert any("analysis #1" in c.value for c in app.caption)


def test_live_feedback_reaches_the_audit_record(monkeypatch):
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    result = copy.deepcopy(SAMPLE_RESULT)
    result["analysis_id"] = store.save_analysis(result)

    app = AppTest.from_file(APP, default_timeout=TIMEOUT)
    app.session_state["result"] = result
    app.session_state["result_is_live"] = True
    app = click(app.run(), "recommendation_incorrect")

    assert any("saved to analysis #1" in s.value for s in app.success)
    record = store.get_analysis(1)
    assert [(f["target"], f["verdict"]) for f in record["feedback"]] == [("recommendation", "incorrect")]
    assert record["timing"]["decided_at"] is not None


def test_live_analysis_failure_is_shown_not_raised(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "test-key")

    def broken_analyze(ticket):
        raise RuntimeError("network down")

    monkeypatch.setattr(src.pipeline, "analyze", broken_analyze)
    app = submit(AppTest.from_file(APP, default_timeout=TIMEOUT).run(), "VPN", "drops")
    assert any("network down" in e.value for e in app.error)
    assert not app.exception


def test_mttr_page_shows_the_store_report():
    app = AppTest.from_file(MTTR_PAGE, default_timeout=TIMEOUT).run()
    assert not app.exception
    values = {m.label: m.value for m in app.metric}
    assert values["Manual (historical)"] == "37.80 hours"
    assert values["Assisted"] == "Not available yet"


def test_mttr_page_shows_assisted_time_after_a_decision():
    analysis_id = store.save_analysis(SAMPLE_RESULT)  # created 2026-12-10T10:00:00
    with sqlite3.connect(store.DB_FILE) as connection:
        connection.execute("UPDATE ticket_timing SET decided_at = '2026-12-10T12:00:00' WHERE analysis_id = ?", (analysis_id,))
    app = AppTest.from_file(MTTR_PAGE, default_timeout=TIMEOUT).run()
    assert {m.label: m.value for m in app.metric}["Assisted"] == "2.00 hours"
