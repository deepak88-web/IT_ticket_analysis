from datetime import datetime, timezone

import streamlit as st

from src.store import save_feedback


VERDICTS = ("Useful", "Incorrect", "Unresolved")


# Save one feedback click.
# Input: Analysis id, target (a ticket ID or "recommendation"), verdict button label, comment.
# Output: Writes to the SQLite audit record for real analyses (integer id);
#         demo samples (text ids) are kept in this session only.
def submit_feedback(analysis_id, target, verdict, comment):
    verdict = verdict.lower()  # the store accepts useful / incorrect / unresolved
    comment = (comment or "").strip()
    if isinstance(analysis_id, int):
        try:
            save_feedback(analysis_id, target, verdict, comment)
        except ValueError as error:
            st.error(f"Feedback was not saved: {error}")
            return
        st.success(f"Feedback saved to analysis #{analysis_id}: {verdict}.")
        return
    st.session_state.setdefault("ui_feedback", []).append({
        "analysis_id": analysis_id,
        "target": target,
        "verdict": verdict,
        "comment": comment,
        "submitted_at": datetime.now(timezone.utc).isoformat(),
    })
    st.success("Feedback noted for this demo session (demo answers are not stored).")


# Show the comment box and the three feedback buttons.
# Input: Analysis id, what the feedback is about, and a unique key prefix for the widgets.
# Output: Streamlit widgets; a click calls submit_feedback.
def show_feedback(analysis_id, target, key_prefix):
    comment = st.text_area(
        "Add a comment (optional)",
        placeholder="Enter your feedback...",
        key=f"{key_prefix}_comment",
    )

    columns = st.columns(3)
    for column, verdict in zip(columns, VERDICTS):
        with column:
            if st.button(
                verdict,
                key=f"{key_prefix}_{verdict.lower()}",
                use_container_width=True,
            ):
                submit_feedback(analysis_id, target, verdict, comment)
