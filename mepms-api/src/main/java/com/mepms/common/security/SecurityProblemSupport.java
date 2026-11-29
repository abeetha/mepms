package com.mepms.common.security;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.server.ServerHttpResponse;
import tools.jackson.databind.ObjectMapper;

public class SecurityProblemSupport {

    private static final String ERROR_TYPE_BASE = "https://mepms.local/errors/";

    private final ObjectMapper objectMapper;

    public SecurityProblemSupport(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    public void writeProblem(
            HttpServletRequest request,
            HttpServletResponse response,
            HttpStatus status,
            String title,
            String detail,
            String code
    ) throws IOException {
        ProblemDetail problem = buildProblem(request != null ? request.getRequestURI() : null, status, title, detail, code);
        response.setStatus(status.value());
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
        objectMapper.writeValue(response.getOutputStream(), problem);
    }

    public void writeProblem(
            ServerHttpResponse response,
            HttpStatus status,
            String title,
            String detail,
            String code
    ) throws IOException {
        ProblemDetail problem = buildProblem(null, status, title, detail, code);
        response.setStatusCode(status);
        response.getHeaders().setContentType(MediaType.APPLICATION_PROBLEM_JSON);
        response.getHeaders().setCacheControl("no-store");
        response.getBody().write(objectMapper.writeValueAsBytes(problem));
        response.flush();
    }

    private ProblemDetail buildProblem(
            String instancePath,
            HttpStatus status,
            String title,
            String detail,
            String code
    ) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(status, detail);
        problem.setTitle(title);
        problem.setType(URI.create(ERROR_TYPE_BASE + code));
        if (instancePath != null && !instancePath.isBlank()) {
            problem.setInstance(URI.create(instancePath));
        }
        problem.setProperty("timestamp", Instant.now().toString());
        return problem;
    }
}
