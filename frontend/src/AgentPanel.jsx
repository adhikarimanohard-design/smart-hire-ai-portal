// frontend/src/AgentPanel.jsx
// AI Screening Agent modal for the recruiter dashboard.
// Mount it only while open ({agentModalOpen && <AgentPanel .../>}) so state resets each time.
// Flow: recruiter gives a goal -> agent runs on the server -> shows PROPOSALS
// -> recruiter ticks what they agree with -> "Apply" executes only those.
import { useState } from 'react';
import './agent.css';

const GOAL_PRESETS = [
  'Shortlist the top 3 and reject clear mismatches',
  'Rank everyone but do not reject anyone',
  'Flag candidates missing must-have skills',
];

export default function AgentPanel({ onClose, job, apiBase, token, showToast, onApplied }) {
  const [goal, setGoal] = useState('');
  const [running, setRunning] = useState(false);
  const [applying, setApplying] = useState(false);
  const [result, setResult] = useState(null);     // { summary, actions, steps }
  const [selected, setSelected] = useState({});   // index -> bool
  const [error, setError] = useState('');

  async function readError(res) {
    const text = await res.text().catch(() => '');
    return text || `Request failed (${res.status})`;
  }

  async function runAgent() {
    setRunning(true);
    setError('');
    setResult(null);
    // Deliberately NOT fetchWithRetry: a retry would run (and bill) the agent twice.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 150000);
    try {
      const res = await fetch(`${apiBase}/agent/screen`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ jobId: job.id, goal }),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(await readError(res));
      const data = await res.json();
      setResult(data);
      // pre-select status proposals; notes too
      const sel = {};
      (data.actions || []).forEach((_, i) => { sel[i] = true; });
      setSelected(sel);
    } catch (err) {
      setError(
        err.name === 'AbortError'
          ? 'The agent took too long. Try again, or ask it to look at fewer candidates.'
          : err.message
      );
    } finally {
      clearTimeout(timer);
      setRunning(false);
    }
  }

  async function applySelected() {
    const chosen = (result?.actions || []).filter((_, i) => selected[i]);
    if (chosen.length === 0) return;
    setApplying(true);
    setError('');
    try {
      const res = await fetch(`${apiBase}/agent/execute`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ jobId: job.id, actions: chosen }),
      });
      if (!res.ok) throw new Error(await readError(res));
      const data = await res.json();
      if (data.errors && data.errors.length) {
        setError(`Applied ${data.applied}, but ${data.errors.length} failed: ${data.errors[0]}`);
      } else {
        showToast(`✅ Applied ${data.applied} change${data.applied === 1 ? '' : 's'}`);
        onClose();
      }
      if (data.applied > 0 && onApplied) onApplied();
    } catch (err) {
      setError(err.message);
    } finally {
      setApplying(false);
    }
  }

  const actions = result?.actions || [];
  const selectedCount = actions.filter((_, i) => selected[i]).length;

  return (
    <div
      className="modal-overlay open"
      onClick={(e) => { if (e.target === e.currentTarget && !running && !applying) onClose(); }}
    >
      <div className="modal" style={{ maxWidth: 680 }}>
        <div className="modal-header">
          <div>
            <div className="modal-title">🤖 AI Screening Agent</div>
            <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 3 }}>{job?.title}</div>
          </div>
          <button className="modal-close" onClick={onClose} disabled={running || applying}>✕</button>
        </div>

        <div className="modal-body">
          {/* STEP 1: give the agent a goal */}
          {!result && (
            <>
              <textarea
                className="agent-goal-input"
                placeholder="What should the agent do? (optional) e.g. “Shortlist the top 3 with strong Spring Boot experience”"
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                maxLength={500}
                disabled={running}
              />
              <div className="agent-chips">
                {GOAL_PRESETS.map((p) => (
                  <button key={p} className="agent-chip" onClick={() => setGoal(p)} disabled={running}>
                    {p}
                  </button>
                ))}
              </div>
              <button className="agent-run-btn" onClick={runAgent} disabled={running}>
                {running ? 'Agent is working…' : '▶ Run agent'}
              </button>
              {running && (
                <div className="agent-thinking">
                  Reading applicants and resumes. This can take up to a minute…
                </div>
              )}
              <p className="agent-hint" style={{ marginTop: 14 }}>
                The agent only <b>proposes</b> changes. Nothing is updated until you approve it.
              </p>
            </>
          )}

          {/* STEP 2: review proposals */}
          {result && (
            <>
              <div className="agent-summary">{result.summary}</div>

              {result.steps?.length > 0 && (
                <details className="agent-trace">
                  <summary>What the agent did ({result.steps.length} steps)</summary>
                  <ol>{result.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
                </details>
              )}

              {actions.length === 0 ? (
                <div className="dash-empty">
                  <div className="no-results-emoji">🤷</div>
                  <h3>No changes proposed</h3>
                  <p>The agent had nothing to suggest (no applicants yet?).</p>
                </div>
              ) : (
                <>
                  <p className="agent-hint">Untick anything you disagree with, then apply.</p>
                  {actions.map((a, i) => (
                    <label key={i} className={`agent-action ${selected[i] ? 'checked' : ''}`}>
                      <input
                        type="checkbox"
                        checked={!!selected[i]}
                        onChange={(e) => setSelected((s) => ({ ...s, [i]: e.target.checked }))}
                      />
                      <div className="agent-action-body">
                        <div className="agent-action-top">
                          <span className="agent-name">{a.candidateName}</span>
                          <span className={`agent-badge ${a.type === 'NOTE' ? 'NOTE' : a.newStatus}`}>
                            {a.type === 'NOTE' ? '📝 NOTE' : a.newStatus}
                          </span>
                        </div>
                        {a.type === 'STATUS_CHANGE' && (
                          <div className="agent-score">
                            <div className="agent-score-bar">
                              <div className="agent-score-fill" style={{ width: `${a.fitScore ?? 0}%` }} />
                            </div>
                            <span>{a.fitScore ?? 0}/100</span>
                          </div>
                        )}
                        <div className="agent-reason">{a.type === 'NOTE' ? a.note : a.reason}</div>
                      </div>
                    </label>
                  ))}
                  <button
                    className="agent-apply-btn"
                    onClick={applySelected}
                    disabled={applying || selectedCount === 0}
                  >
                    {applying ? 'Applying…' : `✅ Apply ${selectedCount} selected`}
                  </button>
                </>
              )}
              <button className="agent-discard-btn" onClick={() => { setResult(null); setSelected({}); }} disabled={applying}>
                ↺ Discard &amp; run again
              </button>
            </>
          )}

          {error && <div className="agent-error">⚠️ {error}</div>}
        </div>
      </div>
    </div>
  );
}
