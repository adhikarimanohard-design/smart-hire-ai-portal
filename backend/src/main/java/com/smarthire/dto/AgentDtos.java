package com.smarthire.dto;

import java.util.ArrayList;
import java.util.List;

/**
 * All request/response shapes for the AI Screening Agent in one file.
 * Public fields on purpose: these are plain JSON carriers.
 */
public class AgentDtos {

    /** POST /api/agent/screen */
    public static class ScreenRequest {
        public String jobId;
        public String goal;           // recruiter's plain-English instruction (optional)
    }

    /** One thing the agent PROPOSES to do. Nothing runs until the recruiter approves. */
    public static class Action {
        public String applicationId;
        public String candidateName;  // filled by the server, never by the AI
        public String type;           // STATUS_CHANGE | NOTE
        public String newStatus;      // SHORTLISTED | PENDING | REJECTED  (STATUS_CHANGE only)
        public Integer fitScore;      // 0-100, agent's own assessment     (STATUS_CHANGE only)
        public String reason;         // why                               (STATUS_CHANGE only)
        public String note;           // text to append to recruiter notes (NOTE only)
    }

    public static class ScreenResponse {
        public String summary;
        public List<Action> actions = new ArrayList<>();
        public List<String> steps = new ArrayList<>();   // trace of what the agent did
    }

    /** POST /api/agent/execute — the subset of actions the recruiter approved */
    public static class ExecuteRequest {
        public String jobId;
        public List<Action> actions;
    }

    public static class ExecuteResponse {
        public int applied;
        public List<String> errors = new ArrayList<>();
    }

    /* ---------------- Candidate "Career Agent" ---------------- */

    /** POST /api/agent/career */
    public static class CareerRequest {
        public String goal;           // e.g. "remote Java roles" (optional)
    }

    public static class JobMatch {
        public String jobId;
        public String title;
        public String company;
        public String location;
        public Integer fitScore;                       // 0-100
        public String why;
        public List<String> missingSkills = new ArrayList<>();
        public String tip;                             // how to improve chances
        public String coverLetter;                     // only for top matches
        public boolean alreadyApplied;                 // set by the server
    }

    public static class CareerResponse {
        public String summary;
        public List<JobMatch> matches = new ArrayList<>();
        public List<String> steps = new ArrayList<>();
    }
}
