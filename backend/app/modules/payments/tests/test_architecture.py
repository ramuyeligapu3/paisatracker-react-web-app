"""Enforces the dependency rule with an AST scan, so layering cannot rot."""
import ast
import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent

# layer -> top-level packages it must NOT import from (relative-import targets)
FORBIDDEN = {
    "domain": {"application", "infrastructure", "repositories", "schemas", "router", "container"},
    "application": {"infrastructure", "repositories", "schemas", "router", "container"},
}
THIRD_PARTY_BANNED_IN_CORE = {"fastapi", "pydantic", "httpx", "beanie", "pymongo", "motor", "starlette"}
APP_IMPORT_ALLOWED = {
    "repositories/payment_repository.py", "repositories/indexes.py",
    "infrastructure/app_adapters.py", "router.py",
}


def imports(path):
    tree = ast.parse(path.read_text())
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for a in node.names:
                yield 0, a.name
        elif isinstance(node, ast.ImportFrom):
            yield node.level, node.module or ""
            if node.level and not node.module:
                for a in node.names:
                    yield node.level, a.name


class ArchitectureTests(unittest.TestCase):
    def files(self, sub):
        return [p for p in (ROOT / sub).rglob("*.py")]

    def test_inner_layers_do_not_depend_on_outer_layers(self):
        for layer, banned in FORBIDDEN.items():
            for f in self.files(layer):
                for level, mod in imports(f):
                    top = mod.split(".")[0]
                    if level >= 2 or (level == 1 and False):
                        self.assertNotIn(top, banned, f"{f.relative_to(ROOT)} imports {mod}")
                    if level == 0:
                        self.assertNotIn(top, THIRD_PARTY_BANNED_IN_CORE, f"{f.relative_to(ROOT)} imports {mod}")

    def test_only_adapters_import_the_host_app(self):
        for f in ROOT.rglob("*.py"):
            rel = f.relative_to(ROOT).as_posix()
            if rel.startswith("tests/") or rel in APP_IMPORT_ALLOWED:
                continue
            for level, mod in imports(f):
                self.assertFalse(level == 0 and mod.split(".")[0] == "backend",
                                 f"{rel} must not import the host app ({mod})")

    def test_no_print_statements_or_bare_gateway_branching_in_core(self):
        for sub in ("domain", "application", "infrastructure", "repositories"):
            for f in self.files(sub):
                tree = ast.parse(f.read_text())
                for node in ast.walk(tree):
                    if isinstance(node, ast.Call) and getattr(node.func, "id", "") == "print":
                        self.fail(f"print() in {f.relative_to(ROOT)}")
        for f in self.files("application"):
            text = f.read_text()
            self.assertNotIn('== "payu"', text)
            self.assertNotIn('== "razorpay"', text)


if __name__ == "__main__":
    unittest.main()
