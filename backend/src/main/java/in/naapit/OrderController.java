package in.naapit;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/orders")
public class OrderController {
    private final JdbcClient jdbc;
    private final Accounts accounts;
    private static final RowMapper<Order> READ_ORDER=(r,n)->new Order(
        UUID.fromString(r.getString("draft_id")),"N-"+r.getLong("shop_order_number"),
        r.getString("customer"),r.getString("garment"),r.getBigDecimal("bust"),r.getBigDecimal("waist"),
        r.getBigDecimal("shoulder"),r.getBigDecimal("length"),r.getBigDecimal("advance"),
        r.getObject("delivery_date",LocalDate.class),r.getString("phone"),r.getString("notes"),r.getString("transcript"),
        r.getBigDecimal("quoted_price"),OrderStatus.valueOf(r.getString("status")),r.getLong("version"),r.getBigDecimal("paid_total"));
    private static final RowMapper<Payment> READ_PAYMENT=(r,n)->new Payment(
        r.getLong("id"),r.getString("request_id"),r.getBigDecimal("amount"),r.getString("kind"),
        r.getString("method"),r.getString("note"),r.getTimestamp("recorded_at")==null?null:r.getTimestamp("recorded_at").toInstant());
    public OrderController(JdbcClient jdbc,Accounts accounts) { this.jdbc=jdbc; this.accounts=accounts; }

    @PostMapping @Transactional
    public Order save(@Valid @RequestBody ConfirmedDraft draft) {
        long shop=accounts.shopId();
        if(!draft.confirmed()) throw bad("Confirm the order before saving.");
        // Serialize this shop's creates to allocate short numbers and arbitrate repeated draft IDs.
        long number=jdbc.sql("SELECT next_order_number FROM shops WHERE id=? AND status='ACTIVE' FOR UPDATE")
            .param(shop).query(Long.class).single();
        var existing=jdbc.sql("SELECT * FROM tailoring_orders WHERE shop_id=? AND draft_id=? FOR UPDATE")
            .params(shop,draft.id().toString()).query(READ_ORDER).optional();
        if(existing.isPresent()) return existing.get();
        validateQuote(draft.quotedPrice(),draft.advance(),null);
        jdbc.sql("""
            INSERT INTO tailoring_orders
            (shop_id,shop_order_number,draft_id,customer,garment,bust,waist,shoulder,length,advance,paid_total,
             delivery_date,phone,notes,transcript,quoted_price)
            VALUES (:shop,:number,:id,:customer,:garment,:bust,:waist,:shoulder,:length,:advance,:advance,
                    :date,:phone,:notes,:transcript,:quote)
            """).param("shop",shop).param("number",number).param("id",draft.id().toString())
            .param("customer",draft.customer().trim()).param("garment",draft.garment()).param("bust",draft.bust())
            .param("waist",draft.waist()).param("shoulder",draft.shoulder()).param("length",draft.length())
            .param("advance",draft.advance()).param("date",draft.deliveryDate()).param("phone",clean(draft.phone()))
            .param("notes",clean(draft.notes())).param("transcript",draft.transcript()).param("quote",draft.quotedPrice()).update();
        jdbc.sql("UPDATE shops SET next_order_number=next_order_number+1 WHERE id=?").param(shop).update();
        if(draft.advance().signum()>0)
            insertPayment(shop,draft.id(),"advance:"+draft.id(),draft.advance(),"ADVANCE","UNKNOWN","Advance recorded with order.");
        return find(shop,draft.id(),true);
    }

    @GetMapping
    public List<Order> orders(@RequestParam(defaultValue="") String q,
            @RequestParam(required=false) OrderStatus status,@RequestParam(required=false) LocalDate dueDate,
            @RequestParam(defaultValue="false") boolean active,
            @RequestParam(defaultValue="0") int offset,@RequestParam(defaultValue="100") int limit) {
        long shop=accounts.shopId();
        if(q.length()>100 || offset<0 || offset>100000 || limit<1 || limit>200) throw bad("Invalid search.");
        String query=q.trim().toLowerCase(java.util.Locale.ROOT);
        String phone=query.matches("[+0-9 ()-]+")?query.replaceAll("[^0-9]",""):"";
        var sql=new StringBuilder("SELECT * FROM tailoring_orders WHERE shop_id=:shop ");
        if(!query.isEmpty()) sql.append("""
            AND (LOCATE(:q,LOWER(customer))>0 OR LOCATE(:q,LOWER(CONCAT('N-',shop_order_number)))>0
                OR (:phone<>'' AND LOCATE(:phone,REGEXP_REPLACE(phone,'[^0-9]',''))>0))
            """);
        if(status!=null) sql.append(" AND status=:status");
        if(dueDate!=null) sql.append(" AND delivery_date=:date");
        if(active) sql.append(" AND status NOT IN ('DELIVERED','CANCELLED')");
        sql.append(" ORDER BY delivery_date,shop_order_number LIMIT :limit OFFSET :offset");
        var statement=jdbc.sql(sql.toString()).param("shop",shop).param("limit",limit).param("offset",offset);
        if(!query.isEmpty()) statement=statement.param("q",query).param("phone",phone);
        if(status!=null) statement=statement.param("status",status.name());
        if(dueDate!=null) statement=statement.param("date",dueDate);
        return statement.query(READ_ORDER).list();
    }
    @GetMapping("/{id}") public Order get(@PathVariable UUID id) { return find(accounts.shopId(),id,false); }

    @PutMapping("/{id}") @Transactional
    public Order edit(@PathVariable UUID id,@Valid @RequestBody EditOrder edit) {
        long shop=accounts.shopId();
        Order old=find(shop,id,true);
        if(old.version()==edit.version()+1 && matches(old,edit)) return old;
        requireVersion(old,edit.version());
        validateQuote(edit.quotedPrice(),old.totalPaid(),old.quotedPrice());
        jdbc.sql("""
            UPDATE tailoring_orders SET customer=:customer,phone=:phone,bust=:bust,waist=:waist,
                shoulder=:shoulder,length=:length,notes=:notes,quoted_price=:quote,delivery_date=:date,
                version=version+1,updated_at=CURRENT_TIMESTAMP(6)
            WHERE shop_id=:shop AND draft_id=:id AND version=:version
            """).param("shop",shop).param("id",id.toString()).param("version",edit.version())
            .param("customer",edit.customer().trim()).param("phone",clean(edit.phone())).param("bust",edit.bust())
            .param("waist",edit.waist()).param("shoulder",edit.shoulder()).param("length",edit.length())
            .param("notes",clean(edit.notes())).param("quote",edit.quotedPrice()).param("date",edit.deliveryDate()).update();
        return find(shop,id,true);
    }
    @PostMapping("/{id}/status") @Transactional
    public Order changeStatus(@PathVariable UUID id,@Valid @RequestBody StatusChange change) {
        long shop=accounts.shopId(); Order old=find(shop,id,true);
        if(old.version()==change.version()+1 && old.status()==change.status()) return old;
        requireVersion(old,change.version());
        if(!old.status().canMoveTo(change.status())) throw bad("Invalid order status transition.");
        jdbc.sql("""
            UPDATE tailoring_orders SET status=?,version=version+1,updated_at=CURRENT_TIMESTAMP(6)
            WHERE shop_id=? AND draft_id=? AND version=?
            """).params(change.status().name(),shop,id.toString(),change.version()).update();
        return find(shop,id,true);
    }

    @GetMapping("/{id}/payments")
    public List<Payment> payments(@PathVariable UUID id) {
        long shop=accounts.shopId(); find(shop,id,false); return paymentHistory(shop,id);
    }
    @PostMapping("/{id}/payments") @Transactional
    public PaymentResult pay(@PathVariable UUID id,@Valid @RequestBody PaymentDraft payment) {
        long shop=accounts.shopId();
        // The row is the common lock for payments, quote edits and status changes.
        Order old=find(shop,id,true);
        var previous=jdbc.sql("SELECT * FROM order_payments WHERE shop_id=? AND order_id=? AND request_id=? FOR UPDATE")
            .params(shop,id.toString(),payment.requestId().toString()).query(READ_PAYMENT).optional();
        if(previous.isPresent()) {
            var p=previous.get();
            if(!amountEquals(p.amount(),payment.amount()) || !p.method().equals(payment.method()) || !p.note().equals(clean(payment.note())))
                throw new ResponseStatusException(HttpStatus.CONFLICT,"Payment request ID already used with different details.");
            return new PaymentResult(old,paymentHistory(shop,id));
        }
        if(old.status()==OrderStatus.CANCELLED) throw bad("Cannot collect payment on a cancelled order.");
        if(old.quotedPrice()==null) throw bad("Enter the quoted price before recording more payments.");
        if(payment.amount().compareTo(old.quotedPrice().subtract(old.totalPaid()))>0) throw bad("Amount exceeds the current balance.");
        insertPayment(shop,id,payment.requestId().toString(),payment.amount(),"PAYMENT",payment.method(),clean(payment.note()));
        jdbc.sql("""
            UPDATE tailoring_orders SET paid_total=paid_total+?,version=version+1,updated_at=CURRENT_TIMESTAMP(6)
            WHERE shop_id=? AND draft_id=?
            """).params(payment.amount(),shop,id.toString()).update();
        return new PaymentResult(find(shop,id,true),paymentHistory(shop,id));
    }
    private void insertPayment(long shop,UUID id,String key,BigDecimal amount,String kind,String method,String note) {
        jdbc.sql("""
            INSERT INTO order_payments(shop_id,order_id,request_id,amount,kind,method,note,recorded_at)
            VALUES(?,?,?,?,?,?,?,CURRENT_TIMESTAMP(6))
            """).params(shop,id.toString(),key,amount,kind,method,note).update();
    }
    private List<Payment> paymentHistory(long shop,UUID id) {
        // Current read: a retry may have established an older REPEATABLE READ snapshot before waiting on the order lock.
        return jdbc.sql("SELECT * FROM order_payments WHERE shop_id=? AND order_id=? ORDER BY id FOR SHARE")
            .params(shop,id.toString()).query(READ_PAYMENT).list();
    }
    private Order find(long shop,UUID id,boolean lock) {
        return jdbc.sql("SELECT * FROM tailoring_orders WHERE shop_id=? AND draft_id=?"+(lock?" FOR UPDATE":""))
            .params(shop,id.toString()).query(READ_ORDER).optional()
            .orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Order not found."));
    }
    private static void requireVersion(Order old,long version) {
        if(old.version()!=version) throw new ResponseStatusException(HttpStatus.CONFLICT,"Order changed. Reload before saving.");
    }
    private static void validateQuote(BigDecimal quote,BigDecimal paid,BigDecimal previous) {
        if(previous!=null && quote==null) throw bad("An existing quote cannot be cleared.");
        if(quote!=null && quote.compareTo(paid)<0) throw bad("Quote cannot be below the amount already paid.");
    }
    private static ResponseStatusException bad(String message) { return new ResponseStatusException(HttpStatus.BAD_REQUEST,message); }
    private static String clean(String value) { return value==null?"":value.trim(); }
    private static boolean amountEquals(BigDecimal a,BigDecimal b) { return a==null?b==null:b!=null && a.compareTo(b)==0; }
    private static boolean matches(Order o,EditOrder e) {
        return o.customer().equals(e.customer().trim()) && o.phone().equals(clean(e.phone())) && o.notes().equals(clean(e.notes()))
            && o.deliveryDate().equals(e.deliveryDate()) && amountEquals(o.bust(),e.bust()) && amountEquals(o.waist(),e.waist())
            && amountEquals(o.shoulder(),e.shoulder()) && amountEquals(o.length(),e.length()) && amountEquals(o.quotedPrice(),e.quotedPrice());
    }

    public record ConfirmedDraft(
            @NotNull UUID id,
            @NotBlank @Size(max = 100) String customer,
            @NotNull @Pattern(regexp = "బ్లౌజ్|Blouse|blouse") String garment,
            @NotNull @DecimalMin("0.01") @Digits(integer = 2, fraction = 2) BigDecimal bust,
            @NotNull @DecimalMin("0.01") @Digits(integer = 2, fraction = 2) BigDecimal waist,
            @NotNull @DecimalMin("0.01") @Digits(integer = 2, fraction = 2) BigDecimal shoulder,
            @NotNull @DecimalMin("0.01") @Digits(integer = 2, fraction = 2) BigDecimal length,
            @NotNull @PositiveOrZero @Digits(integer = 7, fraction = 2) BigDecimal advance,
            @NotNull LocalDate deliveryDate,
            boolean confirmed,
            @Size(max = 25) @Pattern(regexp = "[+0-9 ()-]*") String phone,
            @Size(max = 2000) String notes,
            @Size(max = 10000) String transcript,
            @PositiveOrZero @Digits(integer = 7, fraction = 2) BigDecimal quotedPrice) {
        @AssertTrue public boolean isDeliveryDateSupported() { return supportedDate(deliveryDate); }
    }

    public record EditOrder(
            @NotNull @PositiveOrZero Long version,
            @NotBlank @Size(max = 100) String customer,
            @Size(max = 25) @Pattern(regexp = "[+0-9 ()-]*") String phone,
            @NotNull @DecimalMin("0.01") @Digits(integer = 2, fraction = 2) BigDecimal bust,
            @NotNull @DecimalMin("0.01") @Digits(integer = 2, fraction = 2) BigDecimal waist,
            @NotNull @DecimalMin("0.01") @Digits(integer = 2, fraction = 2) BigDecimal shoulder,
            @NotNull @DecimalMin("0.01") @Digits(integer = 2, fraction = 2) BigDecimal length,
            @Size(max = 2000) String notes,
            @PositiveOrZero @Digits(integer = 7, fraction = 2) BigDecimal quotedPrice,
            @NotNull LocalDate deliveryDate) {
        @AssertTrue public boolean isDeliveryDateSupported() { return supportedDate(deliveryDate); }
    }
    private static boolean supportedDate(LocalDate date) {
        return date != null && date.getYear() >= 1000 && date.getYear() <= 9999;
    }
    public record StatusChange(@NotNull @PositiveOrZero Long version, @NotNull OrderStatus status) {}
    public record Order(UUID id, String orderNumber, String customer, String garment, BigDecimal bust,
                        BigDecimal waist, BigDecimal shoulder, BigDecimal length, BigDecimal advance,
                        LocalDate deliveryDate, String phone, String notes, String transcript,
                        BigDecimal quotedPrice, OrderStatus status, long version, BigDecimal totalPaid) {}
    public record PaymentDraft(@NotNull UUID requestId,
        @NotNull @DecimalMin("0.01") @Digits(integer=7,fraction=2) BigDecimal amount,
        @NotNull @Pattern(regexp="CASH|UPI|OTHER") String method,@Size(max=500) String note) {}
    public record Payment(long id,String requestId,BigDecimal amount,String kind,String method,String note,Instant recordedAt) {}
    public record PaymentResult(Order order,List<Payment> payments) {}
}
