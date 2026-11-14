package in.naapit;

import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.io.IOException;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Locale;
import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.context.annotation.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.core.userdetails.*;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.access.intercept.AuthorizationFilter;
import org.springframework.web.filter.OncePerRequestFilter;

@Configuration
@ConditionalOnWebApplication(type = ConditionalOnWebApplication.Type.SERVLET)
public class SecurityConfig {
    @Bean UserDetailsService users(JdbcClient jdbc) {
        return email -> jdbc.sql("""
            SELECT a.email,a.password_hash,a.role,a.enabled,s.status
            FROM accounts a LEFT JOIN shops s ON s.id=a.shop_id WHERE a.email=?
            """).param(email.trim().toLowerCase(Locale.ROOT)).query((r,n) ->
                User.withUsername(r.getString("email")).password(r.getString("password_hash"))
                    .roles(r.getString("role")).disabled(!r.getBoolean("enabled")
                        || "SUSPENDED".equals(r.getString("status"))).build()).optional()
                .orElseThrow(() -> new UsernameNotFoundException("Invalid credentials."));
    }

    @Bean SecurityFilterChain apiSecurity(HttpSecurity http, JdbcClient jdbc) throws Exception {
        http.authorizeHttpRequests(auth -> auth
                .requestMatchers("/api/auth/csrf", "/api/auth/login", "/api/auth/logout", "/error").permitAll()
                .requestMatchers("/api/auth/me").authenticated()
                .requestMatchers("/api/admin/**").hasRole("ADMIN")
                .requestMatchers("/api/orders", "/api/orders/**", "/api/shop").hasRole("OWNER")
                .anyRequest().denyAll())
            .csrf(Customizer.withDefaults())
            .requestCache(cache -> cache.disable())
            .formLogin(form -> form.loginProcessingUrl("/api/auth/login").usernameParameter("email")
                .successHandler((req,res,auth) -> res.setStatus(204))
                .failureHandler((req,res,error) -> json(res,401,"INVALID_CREDENTIALS")))
            .logout(logout -> logout.logoutUrl("/api/auth/logout").deleteCookies("JSESSIONID")
                .logoutSuccessHandler((req,res,auth) -> res.setStatus(204)))
            .exceptionHandling(errors -> errors
                .authenticationEntryPoint((req,res,error) -> json(res,401,"SIGN_IN_REQUIRED"))
                .accessDeniedHandler((req,res,error) -> json(res,403,
                    error instanceof org.springframework.security.web.csrf.CsrfException ? "CSRF_EXPIRED" : "ACCESS_DENIED")))
            .addFilterBefore(new LoginThrottle(), UsernamePasswordAuthenticationFilter.class)
            .addFilterAfter(new AccountAccessFilter(jdbc), AuthorizationFilter.class);
        return http.build();
    }

    static void json(HttpServletResponse response, int status, String code) throws IOException {
        response.setStatus(status);
        response.setContentType("application/json");
        response.getWriter().write("{\"code\":\"" + code + "\"}");
    }

    // Bounded per-process limiter for a single-instance private pilot. No credentials are logged.
    static class LoginThrottle extends OncePerRequestFilter {
        private final LinkedHashMap<String,long[]> windows = new LinkedHashMap<>();
        @Override protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
                throws ServletException, IOException {
            if (req.getMethod().equals("POST") && req.getServletPath().equals("/api/auth/login")) {
                synchronized (windows) {
                    long now = Instant.now().getEpochSecond();
                    String key = req.getRemoteAddr();
                    long[] window = windows.get(key);
                    if (window == null || now-window[0]>=300) {
                        if (windows.size()>=4096) windows.remove(windows.keySet().iterator().next());
                        window = new long[]{now,0}; windows.put(key,window);
                    }
                    if (++window[1]>30) {
                        res.setHeader("Retry-After", Long.toString(Math.max(1,300-(now-window[0]))));
                        json(res,429,"TRY_LATER"); return;
                    }
                }
            }
            chain.doFilter(req,res);
        }
    }

    static class AccountAccessFilter extends OncePerRequestFilter {
        private final JdbcClient jdbc;
        AccountAccessFilter(JdbcClient jdbc) { this.jdbc=jdbc; }
        @Override protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
                throws ServletException, IOException {
            var auth = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
            if (auth != null && auth.isAuthenticated() && !(auth instanceof org.springframework.security.authentication.AnonymousAuthenticationToken)
                    && !req.getServletPath().equals("/api/auth/csrf")) {
                var state = jdbc.sql("""
                    SELECT a.enabled,a.role,s.status FROM accounts a LEFT JOIN shops s ON s.id=a.shop_id WHERE a.email=?
                    """).param(auth.getName()).query((r,n) -> new State(r.getBoolean("enabled"),r.getString("role"),r.getString("status"))).optional();
                if (state.isEmpty() || !state.get().enabled()
                        || auth.getAuthorities().stream().noneMatch(a -> a.getAuthority().equals("ROLE_"+state.get().role()))) {
                    if(req.getSession(false)!=null) req.getSession(false).invalidate();
                    json(res,401,"SIGN_IN_REQUIRED"); return;
                }
                if("SUSPENDED".equals(state.get().status())) { json(res,403,"SHOP_SUSPENDED"); return; }
            }
            res.setHeader("Cache-Control","no-store");
            chain.doFilter(req,res);
        }
        record State(boolean enabled,String role,String status) {}
    }
}

