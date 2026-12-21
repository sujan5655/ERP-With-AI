"""
Role-based access control.

Each API view declares a `module`. A role gets "rw" (read & write), "r"
(read only) or nothing for each module. The same matrix is sent to the
frontend through /api/auth/me/ so menus and buttons match the backend.
"""

from rest_framework.permissions import SAFE_METHODS, BasePermission

MODULES = [
    "dashboard",
    "catalog",
    "inventory",
    "warehouses",
    "suppliers",
    "purchasing",
    "customers",
    "sales",
    "payments",
    "reports",
    "users",
    "audit",
    "settings",
    "ai",
]

FULL = {module: "rw" for module in MODULES}

ROLE_PERMISSIONS = {
    "SUPER_ADMIN": FULL,
    "COMPANY_ADMIN": FULL,
    "BRANCH_MANAGER": {
        "dashboard": "r",
        "catalog": "rw",
        "inventory": "rw",
        "warehouses": "r",
        "suppliers": "rw",
        "purchasing": "rw",
        "customers": "rw",
        "sales": "rw",
        "payments": "rw",
        "reports": "r",
        "users": "r",
        "audit": "r",
        "settings": "r",
        "ai": "rw",
    },
    "WAREHOUSE_MANAGER": {
        "dashboard": "r",
        "catalog": "r",
        "inventory": "rw",
        "warehouses": "r",
        "suppliers": "r",
        "purchasing": "rw",
        "sales": "r",
        "customers": "r",
        "reports": "r",
        "settings": "r",
        "ai": "rw",
    },
    "SALES_STAFF": {
        "dashboard": "r",
        "catalog": "r",
        "inventory": "r",
        "warehouses": "r",
        "customers": "rw",
        "sales": "rw",
        "payments": "rw",
        "settings": "r",
        "ai": "rw",
    },
    "ACCOUNTANT": {
        "dashboard": "r",
        "catalog": "r",
        "inventory": "r",
        "warehouses": "r",
        "suppliers": "r",
        "purchasing": "r",
        "customers": "r",
        "sales": "r",
        "payments": "rw",
        "reports": "r",
        "audit": "r",
        "settings": "r",
        "ai": "rw",
    },
}


def permissions_for(user):
    if not user or not user.is_authenticated:
        return {}
    if user.is_superuser:
        return FULL
    return ROLE_PERMISSIONS.get(user.role, {})


def has_module_access(user, module, write=False):
    level = permissions_for(user).get(module, "")
    return "w" in level if write else "r" in level


class ModulePermission(BasePermission):
    """Checks `view.module` against the role matrix. Views without a module pass."""

    message = "Your role does not allow this action."

    def has_permission(self, request, view):
        module = getattr(view, "module", None)
        if module is None:
            return True
        write = request.method not in SAFE_METHODS
        return has_module_access(request.user, module, write=write)
