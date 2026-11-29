class ApiError(Exception):
    def __init__(self, status: int, message: str | None = None, code: str | None = None):
        self.status = status
        self.message = message
        self.code = code
