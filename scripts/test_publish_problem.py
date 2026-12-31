"""Regression tests for the LaTeX publisher's solution disclosures."""

from pathlib import Path
import shutil
import tempfile
import unittest
from unittest.mock import patch

import publish_problem


@unittest.skipUnless(shutil.which("pandoc"), "Pandoc is required to publish problems")
class SolutionDisclosureTests(unittest.TestCase):
    def publish(self, solution, *, hint=""):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            problems = root / "problems"
            problems.mkdir()
            (problems / "index.html").write_text(
                '          <tr id="problem-empty"></tr>\n', encoding="utf-8")
            (root / "sitemap.xml").write_text(
                '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"/>',
                encoding="utf-8")
            source = root / "problem.tex"
            source.write_text(
                r"\problem{1600}{Test Problem}{Geometry}" "\n"
                r"\begin{statement}" "\n"
                "Find the answer.\n"
                r"\end{statement}" "\n"
                + hint + "\n"
                + r"\begin{solution}" "\n"
                + solution + "\n"
                + r"\end{solution}" "\n",
                encoding="utf-8",
            )
            with patch.object(publish_problem, "ROOT", root), \
                    patch.object(publish_problem, "PROBLEMS", problems):
                publish_problem.publish(source, 1, None)
            return (problems / "1" / "index.html").read_text(encoding="utf-8")

    def test_default_reveals_all_solution_sections(self):
        html = self.publish(r"""
\subsection*{First section}
First part of the proof.
\subsubsection*{A supporting argument}
Supporting details.
\subsection*{Second section}
Conclusion.
""", hint=r"\hint{Try a simpler case.}")
        # The hint is optional and independent; the solution has one disclosure.
        self.assertEqual(html.count("<details"), 2)
        self.assertEqual(html.count(">Show solution<"), 1)
        self.assertEqual(html.count(">Show hint<"), 1)
        self.assertNotIn('class="proof-part', html)
        self.assertIn('id="first-section"', html)
        self.assertIn('id="a-supporting-argument"', html)
        self.assertIn('id="second-section"', html)
        solution = html.split(">Show solution<", 1)[1]
        self.assertIn("Supporting details.", solution)
        self.assertIn("Conclusion.", solution)

    def test_opt_in_groups_lettered_parts_without_nested_disclosures(self):
        html = self.publish(r"""
% solution-part-disclosures
Shared notation.
\subsection*{(a)(i) First subpart}
First argument.
\subsubsection*{Supporting argument}
Supporting details.
\subsection*{(a)(ii) Second subpart}
Second argument.
\subsection*{(b) Second part}
Conclusion.
""")
        self.assertEqual(html.count("<details"), 2)
        self.assertEqual(html.count(">Show solution (a)<"), 1)
        self.assertEqual(html.count(">Show solution (b)<"), 1)
        self.assertIn("Shared notation.", html.split("<details", 1)[0])
        self.assertNotIn('class="proof-part', html)
        part_a = html.split(">Show solution (a)<", 1)[1].split("</details>", 1)[0]
        self.assertIn("Supporting details.", part_a)
        self.assertIn("Second argument.", part_a)
        self.assertNotIn("Conclusion.", part_a)

    def test_related_problems_follow_collapsed_answers_without_empty_overview(self):
        html = self.publish(r"""
% solution-part-disclosures
\subsection*{(a) First part}
Define the indicators.
\subsection*{(b) Second part}
Compute the mean.
\subsection*{Related problems}
Further reading.
""")
        self.assertNotIn('aria-label="Solution overview"', html)
        self.assertEqual(html.count("<details"), 2)
        first = html.split(">Show solution (a)<", 1)[1].split("</details>", 1)[0]
        self.assertIn("Define the indicators.", first)
        after_answers = html.rsplit("</details>", 1)[1]
        self.assertIn('aria-labelledby="related-problems"', after_answers)
        self.assertIn('id="related-problems"', after_answers)
        self.assertIn("Further reading.", after_answers)


if __name__ == "__main__":
    unittest.main()
