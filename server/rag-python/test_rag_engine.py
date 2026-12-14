import io
import unittest
from unittest.mock import patch

from rag_engine import analyze_project_rag


class RagEngineChartTests(unittest.TestCase):
    def test_chart_queries_do_not_require_utf8_console(self):
        cp1252_stdout = io.TextIOWrapper(io.BytesIO(), encoding="cp1252")
        sample_projects = [
            {
                "project": "Alpha",
                "company": "Acme",
                "requirements": "React, Node.js",
                "status": "Active",
                "members": [{"name": "Alice"}, {"name": "Bob"}],
            }
        ]

        with patch("sys.stdout", cp1252_stdout), patch("rag_engine.search_employees", return_value=[]):
            for question in [
                "Show a chart of projects by status",
                "Give me a chart of number of projects per company",
                "Compare technologies used across projects using a chart",
                "Show distribution of team sizes",
            ]:
                result = analyze_project_rag(
                    project_name="Alpha",
                    company="Acme",
                    prob_statement="Test",
                    requirements="React, Node.js",
                    members=["Alice", "Bob"],
                    question=question,
                    all_projects=sample_projects,
                )
                self.assertEqual(result["type"], "mixed")
                self.assertIn("chart", result)
                self.assertEqual(result["chart"]["type"], "chart")


if __name__ == "__main__":
    unittest.main()
