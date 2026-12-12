import pandas as pd
import streamlit as st


# Format hours for display.
# Input: A number of hours, or None.
# Output: Text such as "37.80 hours", or "Not available yet".
def format_hours(value):
    return f"{value:.2f} hours" if value is not None else "Not available yet"


# Show the two headline numbers and the saving.
# Input: The dict from src.store.mttr_report().
# Output: Three metric boxes.
def display_overall_metrics(report):
    st.subheader("Mean Time to Resolution")
    manual, assisted = report["manual"], report["assisted"]
    columns = st.columns(3)
    with columns[0]:
        st.metric("Manual (historical)", format_hours(manual["overall"]),
                  help=f"Created to resolved, {manual['count']:,} resolved tickets in the CSV")
    with columns[1]:
        st.metric("Assisted", format_hours(assisted["overall"]),
                  help=f"Created to the analyst's decision, {assisted['count']:,} analysed tickets")
    with columns[2]:
        saved = report.get("time_saved_percent")
        st.metric("Time saved (estimate)", f"{saved:.1f}%" if saved is not None else "Not available yet")
    if assisted["count"] == 0:
        st.caption("Assisted time appears after an analyst gives feedback on a live recommendation.")


# Show manual and assisted hours side by side for each priority.
# Input: The dict from src.store.mttr_report().
# Output: A table with one row per priority.
def display_priority_metrics(report):
    st.subheader("By Priority")
    manual, assisted = report["manual"]["by_priority"], report["assisted"]["by_priority"]
    rows = [
        {"Priority": priority, "Manual": format_hours(manual.get(priority)),
         "Assisted": format_hours(assisted.get(priority))}
        for priority in manual
    ]
    st.dataframe(pd.DataFrame(rows), use_container_width=True, hide_index=True)


# Show the whole MTTR report.
# Input: The dict from src.store.mttr_report().
# Output: Metrics, the priority table and the note on what is compared.
def display_mttr_report(report):
    if not isinstance(report, dict) or "manual" not in report or "assisted" not in report:
        st.error("Invalid MTTR report format.")
        return
    display_overall_metrics(report)
    st.divider()
    display_priority_metrics(report)
    if report.get("note"):
        st.info(report["note"])
    st.caption("Baseline times come from synthetic historical tickets.")
