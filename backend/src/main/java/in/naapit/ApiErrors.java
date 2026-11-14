package in.naapit;
import java.util.Map;
import java.util.TreeMap;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

@RestControllerAdvice
public class ApiErrors {
    @ExceptionHandler(org.springframework.dao.DuplicateKeyException.class)
    public ResponseEntity<?> duplicate(Exception failure) {
        return ResponseEntity.status(409).body(Map.of("message", "Request conflicts with an existing record. Reload before retrying."));
    }
    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<?> validation(MethodArgumentNotValidException failure) {
        Map<String, String> fields = new TreeMap<>();
        failure.getBindingResult().getFieldErrors().forEach(e -> fields.put(e.getField(), "Check this value."));
        // Never log rejected values, customer details or measurements.
        return ResponseEntity.badRequest().body(Map.of("message", "Check the highlighted fields.", "fields", fields));
    }
    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<?> status(ResponseStatusException failure) {
        return ResponseEntity.status(failure.getStatusCode()).body(Map.of("message", failure.getReason()));
    }
    @ExceptionHandler({HttpMessageNotReadableException.class, MethodArgumentTypeMismatchException.class})
    public ResponseEntity<?> malformed(Exception failure) {
        return ResponseEntity.badRequest().body(Map.of("message", "Invalid order request."));
    }
}

