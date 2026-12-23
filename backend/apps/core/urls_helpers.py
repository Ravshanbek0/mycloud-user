from django.urls import re_path


def opt_slash(route: str, view, name=None, **kwargs):
    """
    `route` ni oxirgi "/" bilan ham, usiz ham qabul qiladi.

    Frontend ayrim endpointlarni slash'siz chaqiradi (masalan `.../clear`, `.../list`),
    APPEND_SLASH esa POST so'rovlarini redirect qila olmaydi. `<int:pk>` kabi
    path-konvertorlar oddiy regexga aylantiriladi.
    """
    import re

    pattern = route.strip("/")
    pattern = re.sub(r"<int:(\w+)>", r"(?P<\1>[0-9]+)", pattern)
    pattern = re.sub(r"<str:(\w+)>", r"(?P<\1>[^/]+)", pattern)
    return re_path(rf"^{pattern}/?$", view, name=name, **kwargs)
