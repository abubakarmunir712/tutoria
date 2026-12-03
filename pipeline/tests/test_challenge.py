"""Run (from pipeline/):  python -m unittest discover -s tests -v"""

import json
import random
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

from challenge import add_new, parse_questions  # noqa: E402


def item(q="What is 2 + 2?", options=("3", "4", "5", "6"), correct=1, explanation="Add them."):
    return {"question": q, "options": list(options), "correct": correct, "explanation": explanation}


def reply(*items):
    return json.dumps({"questions": list(items)})


class ParseQuestions(unittest.TestCase):
    def test_keeps_a_good_question_and_the_right_option_follows_the_shuffle(self):
        for seed in range(20):
            (q,) = parse_questions(reply(item()), random.Random(seed))
            self.assertEqual(q["options"][q["correct"]], "4")
            self.assertEqual(sorted(q["options"]), ["3", "4", "5", "6"])

    def test_drops_bad_questions(self):
        bad = [
            item(options=("1", "2", "3")),  # three options
            item(options=("1", "1", "2", "3")),  # a repeat
            item(options=("1", "", "2", "3")),  # an empty option
            item(correct=4),  # out of range
            item(correct="1"),  # not a number
            item(q=""),
            "not a dict",
        ]
        self.assertEqual(parse_questions(reply(*bad)), [])

    def test_survives_prose_fences_and_junk(self):
        self.assertEqual(len(parse_questions("```json\n" + reply(item()) + "\n```")), 1)
        self.assertEqual(parse_questions("sorry"), [])
        self.assertEqual(parse_questions('{"questions": "x"}'), [])
        self.assertEqual(parse_questions(""), [])


class AddNew(unittest.TestCase):
    def test_skips_repeats_and_stops_at_the_limit(self):
        a, b = item(q="A?"), item(q="B?")
        have = add_new([], parse_questions(reply(a)), 2)
        have = add_new(have, parse_questions(reply(item(q="a?"), b, item(q="C?"))), 2)
        self.assertEqual([q["question"] for q in have], ["A?", "B?"])


if __name__ == "__main__":
    unittest.main()
