package in.naapit;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.security.web.csrf.CsrfToken;

@RestController
public class ShopController {
    private final Accounts accounts;
    private final JdbcClient jdbc;
    public ShopController(Accounts accounts,JdbcClient jdbc) { this.accounts=accounts; this.jdbc=jdbc; }
    @GetMapping("/api/auth/csrf") public CsrfToken csrf(CsrfToken token) { return token; }
    @GetMapping("/api/auth/me") public Session me() {
        var a=accounts.current();
        return new Session(a.id(),a.email(),a.role(),a.shopId()==null?null:read(accounts.shopId()));
    }
    @GetMapping("/api/shop") public Shop get() { return read(accounts.shopId()); }
    @PutMapping("/api/shop") @Transactional
    public Shop update(@Valid @RequestBody ShopEdit edit) {
        long id=accounts.shopId();
        int count=jdbc.sql("""
            UPDATE shops SET name=?,language=?,setup_complete=TRUE,version=version+1
            WHERE id=? AND version=? AND status='ACTIVE'
            """).params(edit.name().trim(),edit.language(),id,edit.version()).update();
        if(count!=1) throw new ResponseStatusException(HttpStatus.CONFLICT,"Shop changed. Reload settings.");
        return read(id);
    }
    private Shop read(long id) {
        return jdbc.sql("SELECT id,name,language,setup_complete,version FROM shops WHERE id=?").param(id)
            .query((r,n)->new Shop(r.getLong("id"),r.getString("name"),r.getString("language"),
                r.getBoolean("setup_complete"),r.getLong("version"))).single();
    }
    public record Shop(long id,String name,String language,boolean setupComplete,long version) {}
    public record Session(long accountId,String email,String role,Shop shop) {}
    public record ShopEdit(@NotBlank @Size(max=100) String name,
                           @NotNull @Pattern(regexp="te|en") String language,
                           @NotNull @PositiveOrZero Long version) {}
}

