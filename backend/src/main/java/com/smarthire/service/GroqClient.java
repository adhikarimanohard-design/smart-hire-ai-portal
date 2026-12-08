package com.smarthire.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;

/**
 * Client for the Groq API (OpenAI-compatible chat completions with tool calling).
 * Only JDK HttpClient + Jackson: no new dependency.
 */
@Component
public class GroqClient {

    private static final Logger log = LoggerFactory.getLogger(GroqClient.class);

    private static final String GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

    @Value("${groq.api-key:}")
    private String apiKey;

    @Value("${groq.model:llama-3.3-70b-versatile}")
    private String model;

    private final ObjectMapper mapper = new ObjectMapper();
    private final HttpClient http = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(15))
            .build();

    public boolean isConfigured() {
        return apiKey != null && !apiKey.isBlank();
    }

    public ObjectMapper mapper() {
        return mapper;
    }

    /** One round-trip. 429/5xx are retried honouring Retry-After. */
    public JsonNode chat(ArrayNode messages, ArrayNode tools) throws Exception {
        ObjectNode body = mapper.createObjectNode();
        body.put("model", model);
        body.put("temperature", 0.2);
        body.put("max_tokens", 1500);
        body.set("messages", messages);
        body.set("tools", tools);
        body.put("tool_choice", "auto");

        HttpRequest request = HttpRequest.newBuilder(URI.create(GROQ_URL))
                .timeout(Duration.ofSeconds(90))
                .header("content-type", "application/json")
                .header("authorization", "Bearer " + apiKey)
                .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body)))
                .build();

        for (int attempt = 0; ; attempt++) {
            HttpResponse<String> res = http.send(request, HttpResponse.BodyHandlers.ofString());
            int code = res.statusCode();
            if (code == 200) {
                return mapper.readTree(res.body());
            }
            boolean retryable = code == 429 || code == 503 || code == 502 || code == 500;
            if (retryable && attempt < 3) {
                long waitMs = 3000L * (attempt + 1);
                String ra = res.headers().firstValue("retry-after").orElse(null);
                if (ra != null) {
                    try { waitMs = Math.min(20000L, (long) (Double.parseDouble(ra) * 1000) + 500); }
                    catch (NumberFormatException ignored) { }
                }
                log.warn("Groq HTTP {} - retrying in {} ms", code, waitMs);
                Thread.sleep(waitMs);
                continue;
            }
            String snippet = res.body() == null ? "" :
                    res.body().substring(0, Math.min(500, res.body().length()));
            log.error("Groq API error {}: {}", code, snippet);
            throw new RuntimeException(code == 429
                    ? "Groq rate limit hit. Wait a minute and try again."
                    : "AI service error (HTTP " + code + ")");
        }
    }

    /** Callback the agent loop uses to execute a tool the model asked for. */
    public interface ToolRunner {
        String run(String toolName, JsonNode args) throws Exception;
    }

    /**
     * Generic tool-calling loop: the model picks tools, we run them via {@code runner},
     * feed results back, and repeat until it stops calling tools. Returns its final text.
     * Tool errors (including malformed JSON args from small models) go back to the model
     * as tool results instead of crashing the run.
     */
    public String runAgent(String system, String userMessage, ArrayNode tools,
                           int maxIterations, ToolRunner runner) throws Exception {
        ArrayNode messages = mapper.createArrayNode();
        messages.addObject().put("role", "system").put("content", system);
        messages.addObject().put("role", "user").put("content", userMessage);

        for (int i = 0; i < maxIterations; i++) {
            JsonNode resp = chat(messages, tools);
            JsonNode choice = resp.path("choices").path(0);
            JsonNode msg = choice.path("message");
            String finish = choice.path("finish_reason").asText("");
            String text = msg.path("content").asText("");
            messages.add(msg);

            if ("length".equals(finish)) {
                return text + "\n(The model ran out of output space.)";
            }
            JsonNode toolCalls = msg.path("tool_calls");
            if (!toolCalls.isArray() || toolCalls.isEmpty()) {
                return text;
            }
            for (JsonNode tc : toolCalls) {
                String out;
                try {
                    String name = tc.path("function").path("name").asText();
                    String raw = tc.path("function").path("arguments").asText("{}");
                    JsonNode args = raw.isBlank() ? mapper.createObjectNode() : mapper.readTree(raw);
                    out = runner.run(name, args);
                } catch (Exception e) {
                    out = "Error: " + e.getMessage();
                }
                ObjectNode r = messages.addObject();
                r.put("role", "tool");
                r.put("tool_call_id", tc.path("id").asText());
                r.put("content", out);
            }
        }
        return "";
    }
}
