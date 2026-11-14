package in.naapit;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class OrderControllerTest {
    JdbcClient jdbc;
    JdbcClient.StatementSpec statement;
    JdbcClient.MappedQuerySpec<OrderController.Order> query;
    MockMvc mvc;
    UUID id = UUID.fromString("11111111-1111-4111-8111-111111111111");

    @BeforeEach @SuppressWarnings("unchecked")
    void setup() {
        jdbc = mock(JdbcClient.class, withSettings().mockMaker("mock-maker-subclass"));
        statement = mock(JdbcClient.StatementSpec.class, withSettings().mockMaker("mock-maker-subclass").defaultAnswer(RETURNS_SELF));
        query = mock(JdbcClient.MappedQuerySpec.class, withSettings().mockMaker("mock-maker-subclass"));
        when(jdbc.sql(anyString())).thenReturn(statement);
        when(statement.query(any(RowMapper.class))).thenReturn(query);
        when(query.optional()).thenReturn(Optional.of(order(OrderStatus.RECEIVED, 0)));
        var accounts = mock(Accounts.class, withSettings().mockMaker("mock-maker-subclass"));
        when(accounts.shopId()).thenReturn(1L);
        mvc = MockMvcBuilders.standaloneSetup(new OrderController(jdbc, accounts)).setControllerAdvice(new ApiErrors()).build();
    }
    OrderController.Order order(OrderStatus status, long version) {
        return new OrderController.Order(id, "N-1", "Fictional test", "Blouse", new BigDecimal("34"),
                new BigDecimal("28"), new BigDecimal("14"), new BigDecimal("15"), new BigDecimal("500"),
                LocalDate.of(2030, 5, 18), "", "", null, new BigDecimal("1200"), status, version, new BigDecimal("500"));
    }
    @Test void statusGraphRejectsSkippedAndTerminalTransitions() {
        assertTrue(OrderStatus.RECEIVED.canMoveTo(OrderStatus.IN_PROGRESS));
        assertTrue(OrderStatus.IN_PROGRESS.canMoveTo(OrderStatus.READY));
        assertTrue(OrderStatus.READY.canMoveTo(OrderStatus.DELIVERED));
        for (var status : OrderStatus.values()) {
            assertFalse(OrderStatus.DELIVERED.canMoveTo(status));
            assertFalse(OrderStatus.CANCELLED.canMoveTo(status));
        }
        assertFalse(OrderStatus.RECEIVED.canMoveTo(OrderStatus.DELIVERED));
        assertTrue(OrderStatus.READY.canMoveTo(OrderStatus.CANCELLED));
    }
    @Test void openingMissingOrderReturns404() throws Exception {
        when(query.optional()).thenReturn(Optional.empty());
        mvc.perform(get("/api/orders/" + id)).andExpect(status().isNotFound());
    }
    @Test void cannotSkipStraightToDelivered() throws Exception {
        mvc.perform(post("/api/orders/" + id + "/status").contentType("application/json")
                .content("{\"version\":0,\"status\":\"DELIVERED\"}")).andExpect(status().isBadRequest());
        verify(statement, never()).update();
    }
    @Test void staleStatusIsConflict() throws Exception {
        when(query.optional()).thenReturn(Optional.of(order(OrderStatus.IN_PROGRESS, 2)));
        mvc.perform(post("/api/orders/" + id + "/status").contentType("application/json")
                .content("{\"version\":0,\"status\":\"READY\"}")).andExpect(status().isConflict());
        verify(statement, never()).update();
    }
    @Test void exactStatusRetryDoesNotWriteAgain() throws Exception {
        when(query.optional()).thenReturn(Optional.of(order(OrderStatus.READY, 2)));
        mvc.perform(post("/api/orders/" + id + "/status").contentType("application/json")
                .content("{\"version\":1,\"status\":\"READY\"}")).andExpect(status().isOk());
        verify(statement, never()).update();
    }
    @Test void invalidAmountsAndMissingDateDoNotReachDatabase() throws Exception {
        mvc.perform(put("/api/orders/" + id).contentType("application/json").content("""
                {"version":0,"customer":"Fictional","bust":-2,"waist":28,"shoulder":14,
                 "length":15,"quotedPrice":-20}
                """)).andExpect(status().isBadRequest());
        verify(jdbc, never()).sql(anyString());
    }
    @Test void quoteCannotFallBelowRecordedAdvance() throws Exception {
        mvc.perform(put("/api/orders/" + id).contentType("application/json").content("""
                {"version":0,"customer":"Fictional","bust":34,"waist":28,"shoulder":14,
                 "length":15,"quotedPrice":499.99,"deliveryDate":"2030-05-19"}
                """)).andExpect(status().isBadRequest());
        verify(statement, never()).update();
    }
    @Test void missingVersionIsRejected() throws Exception {
        mvc.perform(post("/api/orders/" + id + "/status").contentType("application/json")
                .content("{\"status\":\"IN_PROGRESS\"}")).andExpect(status().isBadRequest());
        verify(jdbc, never()).sql(anyString());
    }
    @Test void unconfirmedCreateCannotWrite() throws Exception {
        mvc.perform(post("/api/orders").contentType("application/json").content("""
                {"id":"11111111-1111-4111-8111-111111111111","customer":"Fictional","garment":"Blouse",
                 "bust":34,"waist":28,"shoulder":14,"length":15,"advance":500,"deliveryDate":"2030-05-18",
                 "confirmed":false}
                """)).andExpect(status().isBadRequest());
        verify(jdbc, never()).sql(anyString());
    }
    @Test void rescheduleWritesOnlyWithCurrentVersion() throws Exception {
        mvc.perform(put("/api/orders/" + id).contentType("application/json").content("""
                {"version":0,"customer":"Fictional","bust":35.5,"waist":28,"shoulder":14,
                 "length":15,"quotedPrice":1200,"deliveryDate":"2031-06-19"}
                """)).andExpect(status().isOk());
        verify(statement).param("date", LocalDate.of(2031, 6, 19));
        verify(statement).param("version", 0L);
        verify(statement).update();
        verify(jdbc).sql(contains("WHERE shop_id=:shop AND draft_id=:id AND version=:version"));
    }
    @Test void staleRescheduleDoesNotWrite() throws Exception {
        when(query.optional()).thenReturn(Optional.of(order(OrderStatus.READY, 4)));
        mvc.perform(put("/api/orders/" + id).contentType("application/json").content("""
                {"version":0,"customer":"Fictional","bust":34,"waist":28,"shoulder":14,
                 "length":15,"quotedPrice":1200,"deliveryDate":"2031-06-19"}
                """)).andExpect(status().isConflict());
        verify(statement, never()).update();
    }
}
