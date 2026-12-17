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


class RagEngineScopeTests(unittest.TestCase):
    def test_project_answers_use_only_the_supplied_project_context(self):
        member_details = [
            {
                "name": "Alice",
                "designation": "Lead Developer",
                "role": "TL",
                "commitment": "full",
                "priority": 10,
            }
        ]

        with patch("rag_engine.search_employees", return_value=[]):
            team = analyze_project_rag(
                project_name="Scoped Project",
                company="Real Client",
                prob_statement="Saved problem",
                requirements="React, Node.js",
                members=["Alice"],
                question="Who is working on this project?",
                member_details=member_details,
                status="On Hold",
                deadline="6 weeks",
            )
            responsibilities = analyze_project_rag(
                project_name="Scoped Project",
                company="Real Client",
                prob_statement="Saved problem",
                requirements="React, Node.js",
                members=["Alice"],
                question="What are the responsibilities of each employee?",
                member_details=member_details,
            )

        self.assertIn("Alice", team["response"])
        self.assertIn("Lead Developer", team["response"])
        self.assertNotIn("Bob", team["response"])
        self.assertIn("Lead Developer", responsibilities["response"])
        self.assertIn("commitment: full", responsibilities["response"])


if __name__ == "__main__":
    unittest.main()
