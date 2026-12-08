// frontend/src/CareerAgentPanel.jsx
// AI Career Agent modal for job seekers. Read-only: it suggests, the candidate acts.
// Mount only while open ({careerOpen && <CareerAgentPanel .../>}) so state resets each time.
import { useState } from 'react';
import './agent.css';

const GOAL_PRESETS = [
  'Find the best jobs for my skills',
  'What should I learn to get more interviews?',
  'Only remote-friendly roles',
];

export default function CareerAgentPanel({ onClose, apiBase, token, showToast, onOpenJob }) {
  const [goal, setGoal] = useState('');
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  async function runAgent() {
    setRunning(true);
    setError('');
    setResult(null);
    // Not fetchWithRetry on purpose: a retry would run the agent twice.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 150000);
    try {
      const res = await fetch(`${apiBase}/agent/career`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ goal }),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error((await res.text().catch(() => '')) || `Request failed (${res.status})`);
      setResult(await res.json());
    } catch (err) {
      setError(
        err.name === 'AbortError'
          ? 'The agent took too long. Please try again.'
          : err.message
      );
    } finally {
      clearTimeout(timer);
      setRunning(false);
    }
  }

  async function copyLetter(text) {
    try {
      await navigator.clipboard.writeText(text);
      showToast('📋 Cover letter copied');
    } catch {
      showToast('Could not copy. Select the text manually.');
    }
  }

  const matches = result?.matches || [];

  return (
    <div
      className="modal-overlay open"
      onClick={(e) => { if (e.target === e.currentTarget && !running) onClose(); }}
    >
      <div className="modal" style={{ maxWidth: 680 }}>
        <div className="modal-header">
          <div>
            <div className="modal-title">🧭 AI Career Agent</div>
            <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 3 }}>
              Finds your best-fit jobs and what to improve
            </div>
          </div>
          <button className="modal-close" onClick={onClose} disabled={running}>✕</button>
        </div>

        <div className="modal-body">
          {!result && (
            <>
              <textarea
                className="agent-goal-input"
                placeholder="What are you looking for? (optional) e.g. “Backend roles where I can use Java and Spring Boot”"
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                maxLength={400}
                disabled={running}
              />
              <div className="agent-chips">
                {GOAL_PRESETS.map((p) => (
                  <button key={p} className="agent-chip" onClick={() => setGoal(p)} disabled={running}>{p}</button>
                ))}
              </div>
              <button className="agent-run-btn" onClick={runAgent} disabled={running}>
                {running ? 'Agent is working…' : '▶ Run agent'}
              </button>
              {running && (
                <div className="agent-thinking">Reading your profile and scanning open jobs. This can take up to a minute…</div>
              )}
              <p className="agent-hint" style={{ marginTop: 14 }}>
                The agent only <b>suggests</b>. It never applies to a job for you. Add your skills and experience
                to your profile for better results.
              </p>
            </>
          )}

          {result && (
            <>
              <div className="agent-summary">{result.summary}</div>

              {result.steps?.length > 0 && (
                <details className="agent-trace">
                  <summary>What the agent did ({result.steps.length} steps)</summary>
                  <ol>{result.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
                </details>
              )}

              {matches.length === 0 ? (
                <div className="dash-empty">
                  <div className="no-results-emoji">🔭</div>
                  <h3>No matches found</h3>
                  <p>There may be no open jobs right now, or your profile has no skills yet.</p>
                </div>
              ) : (
                matches.map((m) => {
                  const tone = m.fitScore >= 70 ? '' : m.fitScore >= 40 ? 'mid' : 'low';
                  return (
                    <div key={m.jobId} className="career-match">
                      <div className="career-match-top">
                        <div>
                          <div className="career-match-title">{m.title}</div>
                          <div className="career-match-sub">
                            {m.company}{m.location ? ` • ${m.location}` : ''}
                            {m.alreadyApplied && <> • <span className="career-applied">✓ Applied</span></>}
                          </div>
                        </div>
                        <div className={`career-score ${tone}`}>
                          <b>{m.fitScore ?? 0}%</b>
                          <small>fit</small>
                        </div>
                      </div>
                      <div className="agent-reason">{m.why}</div>
                      {m.missingSkills?.length > 0 && (
                        <div className="career-missing">
                          {m.missingSkills.map((s, i) => <span key={i}>missing: {s}</span>)}
                        </div>
                      )}
                      {m.tip && <div className="career-tip">💡 {m.tip}</div>}
                      {m.coverLetter && (
                        <details className="career-letter">
                          <summary>✍️ Draft cover letter</summary>
                          <div className="career-letter-text">{m.coverLetter}</div>
                          <div className="career-actions">
                            <button className="career-btn ghost" onClick={() => copyLetter(m.coverLetter)}>Copy</button>
                          </div>
                        </details>
                      )}
                      <div className="career-actions">
                        <button className="career-btn" onClick={() => onOpenJob(m.jobId)}>
                          {m.alreadyApplied ? 'View job' : 'View & Apply →'}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
              <button className="agent-discard-btn" onClick={() => setResult(null)}>↺ Run again</button>
            </>
          )}

          {error && <div className="agent-error">⚠️ {error}</div>}
        </div>
      </div>
    </div>
  );
}
