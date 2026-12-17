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


class RagWorkspaceTests(unittest.TestCase):
    def setUp(self):
        self.projects = [
            {
                "project": "Project A",
                "company": "Acme",
                "prob_statement": "Reduce delays",
                "requirements": "React dashboard",
                "status": "Active",
                "members": [{"name": "Alice"}],
            },
            {
                "project": "Project B",
                "company": "Globex",
                "prob_statement": "Improve reporting",
                "requirements": "Node API",
                "status": "On Hold",
                "members": [{"name": "Bob"}, {"name": "Cara"}, {"name": "Dan"}, {"name": "Eve"}],
            },
        ]

    def ask(self, question):
        return analyze_project_rag(
            project_name="",
            company="",
            prob_statement="",
            requirements="",
            members=[],
            question=question,
            all_projects=self.projects,
            workspace=True,
        )

    def test_active_count_uses_saved_status(self):
        result = self.ask("How many active projects do I have?")
        self.assertIn("1", result["response"])
        self.assertIn("Active means the saved status is exactly", result["response"])

    def test_highest_risk_uses_existing_team_size_rule(self):
        result = self.ask("Which project has the highest risk?")
        self.assertIn("Project A", result["response"])
        self.assertIn("High", result["response"])

    def test_individual_project_brief_is_named(self):
        result = self.ask("Give me the risk brief for Project B.")
        self.assertIn("Risk Brief — Project B", result["response"])
        self.assertIn("On Hold", result["response"])

    def test_portfolio_answers_never_include_unassigned_projects(self):
        result = self.ask("List all my projects.")
        self.assertIn("Project A", result["response"])
        self.assertIn("Project B", result["response"])
        self.assertNotIn("Other TL Project", result["response"])


if __name__ == "__main__":
    unittest.main()
