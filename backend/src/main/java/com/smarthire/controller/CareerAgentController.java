package com.smarthire.controller;

import com.smarthire.config.JwtUtil;
import com.smarthire.dto.AgentDtos.CareerRequest;
import com.smarthire.model.User;
import com.smarthire.repository.UserRepository;
import com.smarthire.service.CareerAgentService;
import com.smarthire.service.GroqClient;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * AI Career Agent endpoint (candidates). Requires a valid JWT of a non-recruiter user.
 */
@RestController
@RequestMapping("/api/agent")
public class CareerAgentController {

    private static final Logger log = LoggerFactory.getLogger(CareerAgentController.class);

    @Autowired private CareerAgentService careerAgent;
    @Autowired private GroqClient groq;
    @Autowired private JwtUtil jwtUtil;
    @Autowired private UserRepository userRepository;

    @Value("${agent.cooldown-seconds:10}")
    private int cooldownSeconds;

    private final Map<String, Long> lastRun = new ConcurrentHashMap<>();

    @PostMapping("/career")
    public ResponseEntity<?> career(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody(required = false) CareerRequest req) {
        try {
            String token = jwtUtil.extractTokenFromHeader(authHeader);
            if (token == null) {
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body("Please log in again.");
            }
            String email;
            try {
                email = jwtUtil.extractEmail(token);
            } catch (Exception e) {
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                        .body("Session expired. Please log in again.");
            }
            User user = userRepository.findByEmail(email).orElse(null);
            if (user == null || !user.isActive()) {
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body("Unknown user.");
            }
            if ("recruiter".equals(user.getRole())) {
                return ResponseEntity.status(HttpStatus.FORBIDDEN)
                        .body("The Career Agent is for job seekers.");
            }
            if (!groq.isConfigured()) {
                return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                        .body("AI agent is not configured on the server (GROQ_API_KEY missing).");
            }

            long now = System.currentTimeMillis();
            Long prev = lastRun.get(user.getId());
            if (prev != null && now - prev < cooldownSeconds * 1000L) {
                long wait = (cooldownSeconds * 1000L - (now - prev)) / 1000 + 1;
                return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                        .body("Please wait " + wait + "s before running the agent again.");
            }
            lastRun.put(user.getId(), now);

            return ResponseEntity.ok(careerAgent.run(user, req == null ? null : req.goal));
        } catch (Exception e) {
            log.error("Career agent failed", e);
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY).body("Agent failed: " + e.getMessage());
        }
    }
}
