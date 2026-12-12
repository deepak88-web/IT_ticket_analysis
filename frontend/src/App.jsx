import { useEffect, useMemo, useState } from "react";
import { analyzeTicket, getFilters, getHealth, getMttr, sendFeedback } from "./api.js";

const DEMOS = [
  ["Answered", "answered"],
  ["Multiple paths", "multiple_paths"],
  ["Needs clarification", "needs_clarification"],
  ["Human review", "needs_human_review"],
];
const OUTCOMES = {
  answered: { label: "Recommendation ready", icon: "✓", tone: "emerald" },
  multiple_paths: { label: "Multiple paths found", icon: "↗", tone: "blue" },
  needs_clarification: { label: "More detail needed", icon: "?", tone: "amber" },
  needs_human_review: { label: "Human review recommended", icon: "!", tone: "rose" },
};
const FILTER_FIELDS = [
  ["application", "Application", "applications"],
  ["category", "Category", "categories"],
  ["assignment_group", "Assignment group", "assignment_groups"],
  ["status", "Status", "statuses"],
  ["environment", "Environment", "environments"],
];

function Icon({ name, className = "h-5 w-5" }) {
  const paths = {
    spark: <><path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3Z"/><path d="m19 14 1.2 2.8L23 18l-2.8 1.2L19 22l-1.2-2.8L15 18l2.8-1.2L19 14Z"/></>,
    chart: <><path d="M4 19V5"/><path d="M4 19h17"/><path d="m7 15 4-4 3 2 5-7"/></>,
    ticket: <><path d="M4 8V5h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4Z"/><path d="M13 5v2m0 3v2m0 3v2"/></>,
    arrow: <><path d="M7 17 17 7"/><path d="M7 7h10v10"/></>,
    check: <><path d="m5 12 4 4L19 6"/></>,
  };
  return <svg aria-hidden="true" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}

function Header({ page, navigate, service }) {
  const isMttr = page === "/mttr";
  return <header className="topbar">
    <a className="brand" href="/" onClick={(event) => { event.preventDefault(); navigate("/"); }}>
      <span className="brand-mark"><Icon name="spark" className="h-5 w-5" /></span>
      <span><strong>SignalDesk</strong><small>IT OPERATIONS</small></span>
    </a>
    <nav className="top-nav" aria-label="Main navigation">
      <button className={!isMttr ? "nav-link active" : "nav-link"} onClick={() => navigate("/")}><Icon name="ticket" /> New ticket</button>
      <button className={isMttr ? "nav-link active" : "nav-link"} onClick={() => navigate("/mttr")}><Icon name="chart" /> MTTR report</button>
    </nav>
    <div className="deployment-links">
      <a className="deployment-link" href="https://it-ticket-analysis-ui.onrender.com" target="_blank" rel="noopener noreferrer">Live app <Icon name="arrow" className="h-3.5 w-3.5" /></a>
      <a className="deployment-link api-docs-link" href="https://it-ticket-analysis-api.onrender.com/docs" target="_blank" rel="noopener noreferrer">API docs <Icon name="arrow" className="h-3.5 w-3.5" /></a>
    </div>
    <div className="service-status"><span className={service === "ok" ? "status-dot" : "status-dot offline"} />{service === "ok" ? "API connected" : service === "checking" ? "Connecting" : "API offline"}</div>
  </header>;
}

function FilterSelect({ field, label, options, selected, onChange }) {
  return <label className="field-label">{label}
    <select value={selected} onChange={(event) => onChange(field, event.target.value)}>
      <option value="">All {label.toLowerCase()}s</option>
      {(options || []).map((value) => <option key={value} value={value}>{value}</option>)}
    </select>
  </label>;
}

function TicketForm({ mode, setMode, demo, setDemo, filters, onSubmit, busy, error }) {
  const [title, setTitle] = useState("VPN connection drops during calls");
  const [description, setDescription] = useState("The VPN disconnects every few minutes when I am on a video call. Other apps lose connection until I reconnect.");
  const [apiKey, setApiKey] = useState("");
  const [chosen, setChosen] = useState({});
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const chosenCount = Object.values(chosen).filter(Boolean).length + Number(Boolean(from)) + Number(Boolean(to));

  function submit(event) {
    event.preventDefault();
    const submittedKey = apiKey.trim();
    setApiKey("");
    onSubmit({ title: title.trim(), description: description.trim(), filters: {
      ...Object.fromEntries(Object.entries(chosen).filter(([, value]) => value).map(([key, value]) => [key, [value]])),
      ...(from ? { date_from: from } : {}), ...(to ? { date_to: to } : {}),
    } }, submittedKey);
  }

  return <section className="panel form-panel">
    <div className="panel-heading"><div><span className="eyebrow">NEW INCIDENT</span><h2>Describe the issue</h2><p>Give the assistant enough context to find relevant fixes.</p></div><span className="step-badge">01 <span>/ 02</span></span></div>
    <form onSubmit={submit}>
      <label className="field-label">Ticket title<span className="required">*</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. VPN connection keeps dropping" required maxLength={180} />
      </label>
      <label className="field-label description-label">Description<span className="required">*</span>
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What happened? Include any error messages or steps to reproduce…" required rows={5} />
        <span className="field-hint">Avoid including passwords or sensitive personal information.</span>
      </label>
      {mode === "live" && <label className="field-label api-key-field">OpenAI API key<span className="required">*</span>
        <input type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="Paste your OpenAI API key" autoComplete="new-password" required />
        <span className="field-hint">Used for this analysis only and not stored by this app. OpenAI bills the key owner; the first live run may also create cached embeddings for the historical tickets.</span>
      </label>}
      <div className="filters-toggle-row"><div><strong>Search filters</strong><span>Restrict which historical tickets are compared</span></div><button type="button" className="text-button" onClick={() => setShowFilters(!showFilters)}>{showFilters ? "Hide filters" : `Add filters${chosenCount ? ` · ${chosenCount}` : ""}`} <span>{showFilters ? "−" : "+"}</span></button></div>
      {showFilters && <div className="filter-grid">
        {FILTER_FIELDS.map(([field, label, key]) => <FilterSelect key={field} field={field} label={label} options={filters?.[key]} selected={chosen[field] || ""} onChange={(name, value) => setChosen((current) => ({ ...current, [name]: value }))} />)}
        <label className="field-label">Created from<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="field-label">Created to<input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
      </div>}
      <div className="form-footer"><button type="button" className="mode-button" onClick={() => { if (mode === "live") setApiKey(""); setMode(mode === "demo" ? "live" : "demo"); }}><span className="mode-dot" />{mode === "demo" ? "Demo mode" : "Live analysis"}<span className="mode-switch">⇄</span></button>
        {mode === "demo" ? <select className="demo-select" aria-label="Demo outcome" value={demo} onChange={(e) => setDemo(e.target.value)}>{DEMOS.map(([label, key]) => <option value={key} key={key}>{label}</option>)}</select> : <span className="live-note">Bring your own API key</span>}
        <button className="primary-button" disabled={busy}>{busy ? <><span className="spinner"/> Analyzing…</> : <>Analyze ticket <Icon name="arrow" className="h-4 w-4" /></>}</button>
      </div>
      {error && <p role="alert" className="error-banner">{error}</p>}
    </form>
  </section>;
}

function ResultView({ result, live, feedback, sendVote, feedbackBusy }) {
  const [comment, setComment] = useState("");
  if (!result) return <section className="empty-result panel"><div className="empty-orbit"><Icon name="spark" className="h-8 w-8" /></div><span className="eyebrow">YOUR ANALYSIS</span><h2>Good decisions start with evidence</h2><p>Submit an incident to see its classification, similar tickets, and recommended next steps.</p><div className="empty-steps"><span><b>1</b> Classify the issue</span><span><b>2</b> Find similar cases</span><span><b>3</b> Review evidence</span></div></section>;
  const classification = result.classification || {};
  const outcome = OUTCOMES[result.outcome] || OUTCOMES.needs_human_review;
  const recommendation = result.recommendation || {};
  const paths = recommendation.paths || [];
  const similar = result.similar || [];
  const confidence = recommendation.confidence;
  const verdicts = [["useful", "Helpful"], ["incorrect", "Incorrect"], ["unresolved", "Still unresolved"]];

  return <div className="result-stack">
    <section className={`outcome-card tone-${outcome.tone}`}><div className="outcome-icon">{outcome.icon}</div><div className="outcome-copy"><span className="eyebrow">ANALYSIS OUTCOME</span><h2>{outcome.label}</h2><p>{result.outcome === "answered" ? "A supported resolution path is available for analyst review." : result.outcome === "multiple_paths" ? "The evidence points to more than one possible cause. Review both paths." : result.outcome === "needs_clarification" ? "A key detail is missing before a safe recommendation can be made." : "The available evidence is not strong enough to recommend an automated resolution."}</p></div><span className="outcome-id">{live && result.analysis_id ? `ANALYSIS #${result.analysis_id}` : "DEMO RESULT"}</span></section>

    <section className="panel classification-panel"><div className="section-heading"><div><span className="eyebrow">MODEL FINDINGS</span><h3>Ticket classification</h3></div><span className="muted-pill">Predicted labels</span></div>
      <div className="classification-grid">{[["Category", "category"], ["Subcategory", "subcategory"], ["Priority", "priority"], ["Assignment group", "assignment_group"]].map(([label, key]) => { const score = Number(classification.confidence?.[key] || 0); return <div className="classification-item" key={key}><span>{label}</span><strong>{classification[key] || "Unknown"}</strong><div className="confidence-track"><i style={{ width: `${Math.min(100, score * 100)}%` }} /></div><small>{Math.round(score * 100)}% confidence{score < 0.6 ? " · confirm" : ""}</small></div>; })}</div>
    </section>

    <section className="panel recommendation-panel"><div className="section-heading"><div><span className="eyebrow">EVIDENCE-BACKED GUIDANCE</span><h3>Recommended next steps</h3></div>{typeof confidence === "number" && <span className="confidence-pill">{Math.round(confidence * 100)}% evidence confidence</span>}</div>
      {result.outcome === "needs_clarification" && <div className="callout amber-callout"><span className="callout-symbol">?</span><div><strong>Ask for clarification</strong><p>{recommendation.clarifying_question || "Please provide more detail about the issue and any error messages."}</p></div></div>}
      {result.outcome === "needs_human_review" && <div className="callout rose-callout"><span className="callout-symbol">!</span><div><strong>Send this ticket for human review</strong><p>No safe recommendation could be supported by the available historical evidence.</p></div></div>}
      {paths.length === 0 && !["needs_clarification", "needs_human_review"].includes(result.outcome) && <p className="muted-copy">No recommendation path is available.</p>}
      {paths.slice(0, 3).map((path, index) => <article className="path-card" key={`${index}-${path.root_cause}`}><div className="path-title"><span>PATH {String(index + 1).padStart(2, "0")}</span>{paths.length > 1 && <b>{index === 0 ? "Most supported" : "Alternative"}</b>}</div><h4>{path.root_cause || "Cause not available"}</h4><ol className="step-list">{(path.steps || []).map((step, stepIndex) => <li key={stepIndex}><span>{stepIndex + 1}</span>{step}</li>)}</ol>
        {!!path.evidence?.length && <div className="evidence-block"><strong>Supporting evidence</strong>{path.evidence.map((item, evidenceIndex) => <blockquote key={evidenceIndex}><span>{item.ticket_id || "Historical ticket"}</span><p>“{item.quote || "No quote provided."}”</p><small>{item.reason}</small></blockquote>)}</div>}
      </article>)}
      {result.outcome !== "needs_clarification" && <div className="feedback-block"><div><strong>Was this recommendation useful?</strong><span>Your feedback helps analysts review the result.</span></div><div className="feedback-actions">{verdicts.map(([value, label]) => <button key={value} disabled={feedbackBusy} className={feedback === value ? "feedback-choice selected" : "feedback-choice"} onClick={() => sendVote("recommendation", value, comment)}>{feedback === value && <Icon name="check" className="h-3.5 w-3.5" />}{label}</button>)}</div><input className="comment-input" value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Optional note for your feedback" /></div>}
    </section>

    <section className="panel similar-panel"><div className="section-heading"><div><span className="eyebrow">SEARCH RESULTS</span><h3>Similar historical tickets</h3></div><span className="muted-pill">{similar.length} found</span></div>
      {!similar.length ? <p className="muted-copy">No similar tickets were found for this analysis.</p> : <div className="similar-list">{similar.map((ticket, index) => <details className="similar-card" key={ticket.ticket_id || index} open={index === 0}><summary><span className="ticket-number">{ticket.ticket_id || `MATCH ${index + 1}`}</span><span className="similar-title">{ticket.title || "Historical ticket"}</span><span className={ticket.status?.toLowerCase() === "open" ? "ticket-status open" : "ticket-status"}>{ticket.status || "Unknown"}</span><span className="detail-chevron">⌄</span></summary><div className="similar-detail"><div><span>Cause label</span><strong>{ticket.cause_label || "Unknown"}</strong></div><div><span>BM25 rank</span><strong>{ticket.bm25_rank ?? "—"}</strong></div><div><span>Vector rank</span><strong>{ticket.vector_rank ?? "—"}</strong></div><div><span>Rerank score</span><strong>{ticket.rerank_score ?? "—"}</strong></div><div className="ticket-feedback">{verdicts.map(([value, label]) => <button key={value} className="mini-feedback" disabled={feedbackBusy} onClick={() => sendVote(ticket.ticket_id, value, "")}>{label}</button>)}</div></div></details>)}</div>}
    </section>
    <p className="result-footnote">The assistant supports analyst decisions. It does not change or resolve tickets automatically. {live ? "Feedback is saved to the audit record." : "Demo feedback stays in this browser session."}</p>
  </div>;
}

function Metric({ label, value, helper, accent }) { return <div className="metric-card"><span>{label}</span><strong className={accent ? "metric-accent" : ""}>{value ?? "Not available"}</strong><small>{helper}</small></div>; }

function MttrPage() {
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => { getMttr().then(setReport).catch((issue) => setError(issue.message)); }, []);
  const priorities = useMemo(() => ["P1", "P2", "P3", "P4"], []);
  if (error) return <div className="panel error-panel"><span className="eyebrow">MTTR REPORT</span><h2>Could not load the report</h2><p>{error}</p><small>Start the FastAPI service and refresh this page.</small></div>;
  if (!report) return <div className="panel loading-panel"><span className="spinner dark-spinner"/> Loading MTTR report…</div>;
  const manual = report.manual || {}, assisted = report.assisted || {};
  const hours = (value) => value == null ? "Not available yet" : `${Number(value).toFixed(2)} h`;
  const max = Math.max(...priorities.map((priority) => manual.by_priority?.[priority] || 0), 1);
  return <div className="mttr-content"><div className="page-intro"><div><span className="eyebrow">PERFORMANCE OVERVIEW</span><h1>Mean time to resolution</h1><p>Compare the historical baseline with ticket analysis assisted workflow.</p></div><span className="report-live"><span className="status-dot"/> Live report</span></div>
    <div className="metric-grid"><Metric label="Manual baseline" value={hours(manual.overall)} helper={`${manual.count || 0} resolved historical tickets`} /><Metric label="Assisted time" value={hours(assisted.overall)} helper={`${assisted.count || 0} analyst decisions recorded`} /><Metric label="Estimated time saved" value={report.time_saved_percent == null ? "Not available yet" : `${report.time_saved_percent}%`} helper="Estimate from the available samples" accent /></div>
    <section className="panel chart-panel"><div className="section-heading"><div><span className="eyebrow">PRIORITY BREAKDOWN</span><h3>Time by ticket priority</h3></div><div className="chart-legend"><span><i className="legend-manual"/> Manual</span><span><i className="legend-assisted"/> Assisted</span></div></div>
      <div className="bar-chart">{priorities.map((priority) => { const base = manual.by_priority?.[priority], assistedHours = assisted.by_priority?.[priority]; return <div className="bar-row" key={priority}><span className="bar-label">{priority}</span><div className="bar-pair"><div className="bar-track"><i className="manual-bar" style={{ width: `${base == null ? 0 : Math.max(2, base / max * 100)}%` }}/></div><span>{hours(base)}</span><div className="bar-track"><i className="assisted-bar" style={{ width: `${assistedHours == null ? 0 : Math.max(2, assistedHours / max * 100)}%` }}/></div><span>{hours(assistedHours)}</span></div></div>; })}</div>
    </section>
    <div className="callout blue-callout mttr-note"><span className="callout-symbol">i</span><div><strong>How to read this comparison</strong><p>{report.note || "Manual time measures creation to resolution. Assisted time measures creation to the analyst's decision. The comparison is an estimate, not a like-for-like resolution time."}</p></div></div>
    <p className="result-footnote">Historical baseline times come from the synthetic ticket dataset. Assisted time appears as analysts give feedback on live recommendations.</p>
  </div>;
}

export default function App() {
  const [page, setPage] = useState(window.location.pathname);
  const [mode, setMode] = useState("live");
  const [demo, setDemo] = useState("answered");
  const [filters, setFilters] = useState(null);
  const [service, setService] = useState("checking");
  const [result, setResult] = useState(null);
  const [isLiveResult, setIsLiveResult] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    getHealth().then(() => setService("ok")).catch(() => setService("offline"));
    getFilters().then(setFilters).catch(() => {});
    const syncPath = () => setPage(window.location.pathname);
    window.addEventListener("popstate", syncPath);
    return () => window.removeEventListener("popstate", syncPath);
  }, []);

  function navigate(path) {
    if (window.location.pathname !== path) window.history.pushState({}, "", path);
    setPage(path);
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function runAnalysis(ticket, apiKey) {
    setError(""); setFeedback(""); setBusy(true);
    try {
      let next;
      if (mode === "demo") {
        const response = await fetch(`/samples/${demo}.json`);
        if (!response.ok) throw new Error("Could not load the selected sample response.");
        next = await response.json();
        next.ticket = ticket;
      } else {
        const dateRange = {};
        if (ticket.filters.date_from) dateRange.from = ticket.filters.date_from;
        if (ticket.filters.date_to) dateRange.to = ticket.filters.date_to;
        const liveFilters = { ...ticket.filters };
        delete liveFilters.date_from; delete liveFilters.date_to;
        if (Object.keys(dateRange).length) liveFilters.created_at = dateRange;
        next = await analyzeTicket({ ...ticket, filters: liveFilters }, apiKey);
        setService("ok");
      }
      setResult(next); setIsLiveResult(mode === "live");
      navigate("/analysis");
    } catch (issue) {
      setError(mode === "live" ? `${issue.message}. Check the API server, key validity, and OpenAI account quota.` : issue.message);
    } finally { setBusy(false); }
  }

  async function submitFeedback(target, verdict, comment) {
    if (!isLiveResult || !result?.analysis_id) { setFeedback(verdict); return; }
    setFeedbackBusy(true);
    try { await sendFeedback({ analysis_id: result.analysis_id, target, verdict, comment }); if (target === "recommendation") setFeedback(verdict); }
    catch (issue) { setError(`Could not save feedback: ${issue.message}`); }
    finally { setFeedbackBusy(false); }
  }

  const safePage = ["/", "/analysis", "/mttr"].includes(page) ? page : "/";
  return <div className="app-shell"><Header page={safePage} navigate={navigate} service={service}/>
    <main className={safePage === "/mttr" ? "main-content mttr-main" : "main-content"}>
      {safePage === "/" && <><div className="page-intro"><div><span className="eyebrow">SUPPORT WORKSPACE <span className="intro-separator">/</span> INCIDENT TRIAGE</span><h1>New ticket analysis</h1><p>Describe an incident to find relevant history and evidence-backed next steps.</p></div><div className="privacy-chip"><span>✳</span> Analyst stays in control</div></div>
        <div className="ticket-entry-page"><TicketForm mode={mode} setMode={setMode} demo={demo} setDemo={setDemo} filters={filters} onSubmit={runAnalysis} busy={busy} error={error}/></div>
      </>}
      {safePage === "/analysis" && <div className="results-page"><div className="result-page-heading"><div><span className="eyebrow">SUPPORT WORKSPACE <span className="intro-separator">/</span> ANALYSIS RESULT</span><h1>Ticket analysis</h1><p>Review the findings and evidence before deciding what to do next.</p></div><button className="secondary-button" onClick={() => navigate("/")}>＋ <span>Analyze another ticket</span></button></div>{error && <p role="alert" className="error-banner result-error">{error}</p>}{result?.ticket && <section className="submitted-ticket"><div><span className="eyebrow">SUBMITTED INCIDENT</span><h2>{result.ticket.title}</h2><p>{result.ticket.description}</p></div><span className="submitted-badge">{isLiveResult ? "LIVE ANALYSIS" : "DEMO"}</span></section>}<ResultView result={result} live={isLiveResult} feedback={feedback} sendVote={submitFeedback} feedbackBusy={feedbackBusy}/></div>}
      {safePage === "/mttr" && <MttrPage/>}
      <footer className="app-footer"><span>SignalDesk <i>·</i> IT Ticket Analysis Assistant</span><span>Evidence-led support <i>·</i> Human-reviewed outcomes</span></footer>
    </main>
  </div>;
}
