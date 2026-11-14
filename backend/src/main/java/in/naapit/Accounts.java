package in.naapit;

import java.util.Locale;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class Accounts {
    private final JdbcClient jdbc;
    public Accounts(JdbcClient jdbc) { this.jdbc=jdbc; }
    public Account current() {
        var auth=SecurityContextHolder.getContext().getAuthentication();
        if(auth==null || !auth.isAuthenticated() || auth instanceof org.springframework.security.authentication.AnonymousAuthenticationToken)
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED,"Sign in required.");
        var account=jdbc.sql("SELECT id,email,role,shop_id FROM accounts WHERE email=? AND enabled=TRUE")
            .param(auth.getName()).query((r,n)->new Account(r.getLong("id"),r.getString("email"),r.getString("role"),
                r.getObject("shop_id",Long.class))).optional()
            .orElseThrow(()->new ResponseStatusException(HttpStatus.UNAUTHORIZED,"Sign in required."));
        return account;
    }
    public long shopId() {
        var a=current();
        if(!"OWNER".equals(a.role()) || a.shopId()==null) throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Owner account required.");
        var status=jdbc.sql("SELECT status FROM shops WHERE id=?").param(a.shopId()).query(String.class).single();
        if(!"ACTIVE".equals(status)) throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Shop suspended.");
        return a.shopId();
    }
    public record Account(long id,String email,String role,Long shopId) {}
}
@Configuration
class Passwords {
    @Bean PasswordEncoder passwordEncoder() { return new BCryptPasswordEncoder(12); }
}

