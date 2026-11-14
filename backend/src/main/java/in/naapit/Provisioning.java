package in.naapit;

import java.nio.file.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.transaction.PlatformTransactionManager;

@Component
public class Provisioning implements CommandLineRunner {
    private final JdbcClient jdbc;
    private final PasswordEncoder passwords;
    private final Environment env;
    private final TransactionTemplate transactions;
    public Provisioning(JdbcClient jdbc,PasswordEncoder passwords,Environment env,PlatformTransactionManager manager) {
        this.jdbc=jdbc; this.passwords=passwords; this.env=env; this.transactions=new TransactionTemplate(manager);
    }
    @Override public void run(String... args) throws Exception {
        String email=env.getProperty("naapit.provision.email");
        String mapEmail=env.getProperty("naapit.map.email");
        if(email==null && mapEmail==null) return;
        if(!"none".equals(env.getProperty("spring.main.web-application-type")))
            throw new IllegalArgumentException("Provision and map only with --spring.main.web-application-type=none.");
        if(email!=null && mapEmail!=null) throw new IllegalArgumentException("Use one operation at a time.");
        if(email!=null) provision(email); else mapLegacy(mapEmail);
    }
    private void provision(String rawEmail) {
        String email=rawEmail.trim().toLowerCase(Locale.ROOT);
        String password=env.getProperty("naapit.provision.password","");
        String role=env.getProperty("naapit.provision.role","OWNER");
        if(!email.matches("[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+[.][A-Za-z]{2,}") || email.length()>254
                || !Set.of("OWNER","ADMIN").contains(role) || password.length()<12 || password.getBytes(StandardCharsets.UTF_8).length>72)
            throw new IllegalArgumentException("Provide a valid email, OWNER/ADMIN role and a password of 12+ characters, at most 72 UTF-8 bytes.");
        String hash=passwords.encode(password);
        transactions.executeWithoutResult(tx -> {
            if(jdbc.sql("SELECT COUNT(*) FROM accounts WHERE email=?").param(email).query(Long.class).single()!=0)
                throw new IllegalArgumentException("Account already exists; no changes made.");
            Long shop=null;
            if(role.equals("OWNER")) {
                var key=new org.springframework.jdbc.support.GeneratedKeyHolder();
                jdbc.sql("INSERT INTO shops () VALUES ()").update(key);
                shop=key.getKey().longValue();
            }
            jdbc.sql("INSERT INTO accounts(email,password_hash,role,shop_id) VALUES(:email,:hash,:role,:shop)")
                .param("email",email).param("hash",hash).param("role",role).param("shop",shop).update();
        });
        System.out.println("Account provisioned. No password was printed.");
    }
    private void mapLegacy(String rawEmail) throws Exception {
        var path=Path.of(Objects.requireNonNull(env.getProperty("naapit.map.ids-file"),"Set NAAPIT_MAP_IDS_FILE."));
        var ids=Files.readAllLines(path).stream().map(String::trim).filter(s->!s.isEmpty()).map(UUID::fromString).distinct().toList();
        if(ids.isEmpty() || ids.size()>500) throw new IllegalArgumentException("Supply 1–500 explicit draft IDs.");
        transactions.executeWithoutResult(tx -> {
            long shop=jdbc.sql("SELECT shop_id FROM accounts WHERE email=? AND role='OWNER'")
                .param(rawEmail.trim().toLowerCase(Locale.ROOT)).query(Long.class).single();
            jdbc.sql("SELECT id FROM shops WHERE id=? FOR UPDATE").param(shop).query(Long.class).single();
            for(UUID id:ids) {
                long number=jdbc.sql("SELECT order_number FROM tailoring_orders WHERE draft_id=? AND shop_id IS NULL FOR UPDATE")
                    .param(id.toString()).query(Long.class).optional()
                    .orElseThrow(()->new IllegalArgumentException("A selected row is missing or already assigned; mapping rolled back."));
                if(jdbc.sql("SELECT COUNT(*) FROM tailoring_orders WHERE shop_id=? AND shop_order_number=?")
                        .params(shop,number).query(Long.class).single()>0) {
                    number=jdbc.sql("SELECT COALESCE(MAX(shop_order_number),0)+1 FROM tailoring_orders WHERE shop_id=?")
                            .param(shop).query(Long.class).single();
                }
                jdbc.sql("UPDATE tailoring_orders SET shop_id=?,shop_order_number=?,version=version+1 WHERE draft_id=? AND shop_id IS NULL")
                    .params(shop,number,id.toString()).update();
                jdbc.sql("UPDATE order_payments SET shop_id=? WHERE order_id=? AND shop_id IS NULL")
                    .params(shop,id.toString()).update();
            }
            long max=jdbc.sql("SELECT COALESCE(MAX(shop_order_number),0) FROM tailoring_orders WHERE shop_id=?")
                .param(shop).query(Long.class).single();
            jdbc.sql("UPDATE shops SET next_order_number=GREATEST(next_order_number,?) WHERE id=?").params(max+1,shop).update();
        });
        System.out.println("Mapped "+ids.size()+" explicitly selected legacy orders; advances preserved.");
    }
}

