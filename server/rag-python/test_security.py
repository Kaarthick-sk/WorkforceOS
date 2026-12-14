import ast
import os
import unittest

from auth import is_valid_secret


HERE = os.path.dirname(os.path.abspath(__file__))


class RagSecretTests(unittest.TestCase):
    def test_matching_secret_is_accepted(self):
        self.assertTrue(is_valid_secret("shared-secret", "shared-secret"))

    def test_wrong_or_missing_secret_is_rejected(self):
        self.assertFalse(is_valid_secret("wrong-secret", "shared-secret"))
        self.assertFalse(is_valid_secret(None, "shared-secret"))
        self.assertFalse(is_valid_secret("", "shared-secret"))
        self.assertFalse(is_valid_secret("shared-secret", ""))
        self.assertFalse(is_valid_secret(1234, "shared-secret"))


class RagApiStructureTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(os.path.join(HERE, "main.py"), "r", encoding="utf-8") as handle:
            cls.tree = ast.parse(handle.read())

    def test_every_post_endpoint_requires_the_rag_secret(self):
        checked = 0
        for node in ast.walk(self.tree):
            if not isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                continue
            for decorator in node.decorator_list:
                if not isinstance(decorator, ast.Call):
                    continue
                if not isinstance(decorator.func, ast.Attribute):
                    continue
                if decorator.func.attr != "post":
                    continue
                checked += 1

                dependencies = None
                for keyword in decorator.keywords:
                    if keyword.arg == "dependencies":
                        dependencies = keyword.value
                self.assertIsNotNone(
                    dependencies,
                    f"{node.name} is missing a RAG secret dependency",
                )
                self.assertIsInstance(dependencies, ast.List)
                self.assertTrue(
                    any(
                        isinstance(item, ast.Call)
                        and isinstance(item.func, ast.Name)
                        and item.func.id == "Depends"
                        and item.args
                        and isinstance(item.args[0], ast.Name)
                        and item.args[0].id == "require_rag_secret"
                        for item in dependencies.elts
                    ),
                    f"{node.name} must depend on require_rag_secret",
                )
        self.assertGreaterEqual(checked, 4)

    def test_cors_does_not_allow_every_origin(self):
        for node in ast.walk(self.tree):
            if not isinstance(node, ast.Call):
                continue
            if not isinstance(node.func, ast.Attribute) or node.func.attr != "add_middleware":
                continue
            for keyword in node.keywords:
                if keyword.arg != "allow_origins":
                    continue
                if isinstance(keyword.value, ast.List):
                    literals = [
                        item.value
                        for item in keyword.value.elts
                        if isinstance(item, ast.Constant)
                    ]
                    self.assertNotIn("*", literals, "CORS must not allow every origin")


if __name__ == "__main__":
    unittest.main()
