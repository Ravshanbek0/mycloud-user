from rest_framework.pagination import LimitOffsetPagination


class DefaultPagination(LimitOffsetPagination):
    """Frontend `?limit=10&offset=0` va `{count, next, previous, results}` formatini kutadi."""

    default_limit = 20
    max_limit = 100
