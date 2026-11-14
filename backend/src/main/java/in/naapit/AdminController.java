package in.naapit;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/admin")
public class AdminController {
 private final JdbcClient jdbc; private final Accounts accounts;
 public AdminController(JdbcClient jdbc,Accounts accounts){this.jdbc=jdbc;this.accounts=accounts;}
 private long admin(){var a=accounts.current();if(!"ADMIN".equals(a.role()))throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Admin required.");return a.id();}
 @GetMapping("/overview") public Map<String,Long> overview(){admin();return Map.of("total",count(""),"active",count(" WHERE status='ACTIVE'"),"suspended",count(" WHERE status='SUSPENDED'"));}
 private long count(String suffix){return jdbc.sql("SELECT COUNT(*) FROM shops"+suffix).query(Long.class).single();}
 @GetMapping("/shops") public List<Shop> shops(@RequestParam(defaultValue="") String q,@RequestParam(defaultValue="0") int offset){
  admin();if(q.length()>100||offset<0)throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Invalid search.");
  return jdbc.sql("SELECT s.id,s.name,s.status,s.version,s.created_at,a.email FROM shops s LEFT JOIN accounts a ON a.shop_id=s.id WHERE LOCATE(LOWER(?),LOWER(s.name))>0 OR LOCATE(LOWER(?),LOWER(a.email))>0 ORDER BY s.id DESC LIMIT 100 OFFSET ?")
   .params(q.trim(),q.trim(),offset).query((r,n)->new Shop(r.getLong("id"),r.getString("name"),r.getString("email"),r.getString("status"),r.getLong("version"),r.getTimestamp("created_at").toInstant())).list();
 }
 @PostMapping("/shops/{id}/status") @Transactional public Map<String,String> change(@PathVariable long id,@Valid @RequestBody Change change){
  long actor=admin();var old=jdbc.sql("SELECT status,version FROM shops WHERE id=? FOR UPDATE").param(id).query((r,n)->new State(r.getString(1),r.getLong(2))).optional().orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Shop not found."));
  if(old.version()!=change.version()||old.status().equals(change.status()))throw new ResponseStatusException(HttpStatus.CONFLICT,"Shop changed. Reload before making another change.");
  jdbc.sql("UPDATE shops SET status=?,version=version+1 WHERE id=?").params(change.status(),id).update();
  jdbc.sql("INSERT INTO admin_audit(actor_id,shop_id,action,reason) VALUES(?,?,?,?)").params(actor,id,change.status().equals("SUSPENDED")?"SUSPEND":"REACTIVATE",change.reason().trim()).update();
  return Map.of("status",change.status());
 }
 @GetMapping("/audit") public List<Audit> audit(@RequestParam(defaultValue="0") long before){admin();return jdbc.sql("SELECT h.*,a.email,s.name FROM admin_audit h JOIN accounts a ON a.id=h.actor_id JOIN shops s ON s.id=h.shop_id WHERE (?=0 OR h.id<?) ORDER BY h.id DESC LIMIT 100").params(before,before).query((r,n)->new Audit(r.getLong("id"),r.getString("email"),r.getLong("shop_id"),r.getString("name"),r.getString("action"),r.getString("reason"),r.getTimestamp("created_at").toInstant())).list();}
 record State(String status,long version){}
 public record Shop(long id,String name,String email,String status,long version,Instant createdAt){}
 public record Audit(long id,String actor,long shopId,String shop,String action,String reason,Instant createdAt){}
 public record Change(@NotNull @Pattern(regexp="ACTIVE|SUSPENDED") String status,@NotBlank @Size(max=500) String reason,@NotNull @PositiveOrZero Long version){}
}
