package com.smarthire.controller;

import com.smarthire.config.JwtUtil;
import com.smarthire.dto.AgentDtos.ExecuteRequest;
import com.smarthire.dto.AgentDtos.ScreenRequest;
import com.smarthire.model.Job;
import com.smarthire.model.User;
import com.smarthire.repository.JobRepository;
import com.smarthire.repository.UserRepository;
import com.smarthire.service.GroqClient;
import com.smarthire.service.RecruiterAgentService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * AI Screening Agent endpoints.
 *
 * Unlike most of this app's endpoints, these REALLY check the JWT:
 * the caller must be a recruiter AND the owner of the job. Otherwise anyone
 * could burn your AI credits or change application statuses.
 */
@RestController
@RequestMapping("/api/agent")
public class AgentController {

    private static final Logger log = LoggerFactory.getLogger(AgentController.class);

    @Autowired private RecruiterAgentService agentService;
    @Autowired private GroqClient groq;
    @Autowired private JwtUtil jwtUtil;
    @Autowired private UserRepository userRepository;
    @Autowired private JobRepository jobRepository;

    @Value("${agent.cooldown-seconds:10}")
    private int cooldownSeconds;

    private final Map<String, Long> lastRun = new ConcurrentHashMap<>();

    private record Auth(User user, Job job) {}

    @PostMapping("/screen")
    public ResponseEntity<?> screen(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody ScreenRequest req) {
        try {
            Auth auth = authorize(authHeader, req.jobId);

            if (!groq.isConfigured()) {
                return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                        .body("AI agent is not configured on the server (GROQ_API_KEY missing).");
            }

            long now = System.currentTimeMillis();
            Long prev = lastRun.get(auth.user().getId());
            if (prev != null && now - prev < cooldownSeconds * 1000L) {
                long wait = (cooldownSeconds * 1000L - (now - prev)) / 1000 + 1;
                return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                        .body("Please wait " + wait + "s before running the agent again.");
            }
            lastRun.put(auth.user().getId(), now);

            return ResponseEntity.ok(agentService.screen(auth.job(), req.goal));

        } catch (ResponseStatusException e) {
            return ResponseEntity.status(e.getStatusCode()).body(e.getReason());
        } catch (Exception e) {
            log.error("Agent screen failed", e);
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY)
                    .body("Agent failed: " + e.getMessage());
        }
    }

    @PostMapping("/execute")
    public ResponseEntity<?> execute(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody ExecuteRequest req) {
        try {
            Auth auth = authorize(authHeader, req.jobId);
            return ResponseEntity.ok(agentService.execute(auth.job(), req.actions));
        } catch (ResponseStatusException e) {
            return ResponseEntity.status(e.getStatusCode()).body(e.getReason());
        } catch (Exception e) {
            log.error("Agent execute failed", e);
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    /** JWT -> user (must be an active recruiter) -> job (must be posted by that user). */
    private Auth authorize(String authHeader, String jobId) {
        String token = jwtUtil.extractTokenFromHeader(authHeader);
        if (token == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please log in again.");
        }
        String email;
        try {
            email = jwtUtil.extractEmail(token);
        } catch (Exception e) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Session expired. Please log in again.");
        }
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Unknown user."));
        if (!user.isActive() || !"recruiter".equals(user.getRole())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Recruiter account required.");
        }
        if (jobId == null || jobId.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "jobId is required.");
        }
        Job job = jobRepository.findById(jobId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Job not found."));
        if (!user.getId().equals(job.getPostedBy())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You can only run the agent on your own jobs.");
        }
        return new Auth(user, job);
    }
}
