// frontend/src/AgentShowcase.jsx
// Two small presentational components:
//  - AgentHomeSection: the "showcase" block on the public home screen
//  - AgentBanner: the always-visible launcher on the candidate / recruiter dashboards
import './agent.css';

export function AgentHomeSection({ onCandidate, onRecruiter }) {
  return (
    <section className="agents-home fade-up" id="ai-agents">
      <div className="agents-home-eyebrow">✦ NEW · AGENTIC AI</div>
      <h2 className="agents-home-title">
        Two AI agents. <span>One hiring loop.</span>
      </h2>
      <p className="agents-home-sub">
        These aren&apos;t chatbots. Each agent gets a goal, decides which tools to use, reads real data
        from the platform, and hands you a plan. You stay in control of every decision.
      </p>

      <div className="agents-grid">
        <div className="agent-card">
          <div className="agent-card-tag">FOR JOB SEEKERS</div>
          <h3>🧭 AI Career Agent</h3>
          <p>Tell it what you want. It scans every open job against your profile and tells you where you actually stand.</p>
          <ul>
            <li>Ranks open jobs with an honest 0-100 fit score and the reason why</li>
            <li>Shows the exact skills you&apos;re missing for each role</li>
            <li>Drafts a tailored cover letter for your top matches</li>
          </ul>
          <button className="agent-card-cta" onClick={onCandidate}>Try the Career Agent →</button>
        </div>

        <div className="agent-card recruiter">
          <div className="agent-card-tag">FOR RECRUITERS</div>
          <h3>🤖 AI Screening Agent</h3>
          <p>Give it a job. It reads every applicant and PDF resume, then proposes who to shortlist, hold or reject.</p>
          <ul>
            <li>Reads resumes and profiles itself, no copy-pasting</li>
            <li>Proposes status changes with a score and reasoning per candidate</li>
            <li>Nothing changes until you tick it and approve</li>
          </ul>
          <button className="agent-card-cta" onClick={onRecruiter}>Try the Screening Agent →</button>
        </div>
      </div>

      <div className="agent-flow">
        <div className="agent-flow-step"><div className="agent-flow-num">01</div><b>Goal</b><span>You say what you want in plain English.</span></div>
        <div className="agent-flow-step"><div className="agent-flow-num">02</div><b>Tool calls</b><span>The agent fetches jobs, profiles and resumes on its own.</span></div>
        <div className="agent-flow-step"><div className="agent-flow-num">03</div><b>Proposal</b><span>It returns scored, explained suggestions.</span></div>
        <div className="agent-flow-step"><div className="agent-flow-num">04</div><b>You decide</b><span>Approve, edit or discard. Humans make the final call.</span></div>
      </div>

      <div className="agent-guards">
        <span className="agent-guard">🛡️ Human-in-the-loop</span>
        <span className="agent-guard">🔒 Prompt-injection defence</span>
        <span className="agent-guard">🙈 Blind screening: no names sent to the AI</span>
        <span className="agent-guard">⚡ Groq · Llama 3.3 70B</span>
      </div>
    </section>
  );
}

export function AgentBanner({ icon, title, desc, cta, onLaunch, disabled, children }) {
  return (
    <div className="agent-banner fade-up">
      <div className="agent-banner-icon">{icon}</div>
      <div className="agent-banner-text">
        <div className="agent-banner-title">
          {title} <span className="agent-new-badge">AGENTIC AI</span>
        </div>
        <div className="agent-banner-desc">{desc}</div>
      </div>
      <div className="agent-banner-actions">
        {children}
        <button className="agent-banner-btn" onClick={onLaunch} disabled={disabled}>{cta}</button>
      </div>
    </div>
  );
}
