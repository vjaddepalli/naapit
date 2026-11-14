package in.naapit;
public enum OrderStatus {
    RECEIVED, IN_PROGRESS, READY, DELIVERED, CANCELLED;
    public boolean canMoveTo(OrderStatus next) {
        return switch (this) {
            case RECEIVED -> next == IN_PROGRESS || next == CANCELLED;
            case IN_PROGRESS -> next == READY || next == CANCELLED;
            case READY -> next == DELIVERED || next == CANCELLED;
            case DELIVERED, CANCELLED -> false;
        };
    }
}

