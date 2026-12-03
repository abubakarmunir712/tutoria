"""Tutoria Challenge: a set of multiple-choice questions built from the curriculum records."""

import json
import random
import re

from llm.prompts import format_context

CHALLENGE_SYSTEM = """You write multiple-choice questions for a Ghanaian school child, from the \
Ghana NaCCA curriculum extracts you are given.

Rules:
- Each question tests ONE idea from the extracts, at the child's class level, in plain, friendly English.
- Exactly 4 options. Exactly ONE is correct; the other three are believable mistakes a child could \
  make, never silly, never "all/none of the above", never two right answers.
- Questions must be answerable from the question alone (no pictures, no "see the passage").
- Use Ghanaian contexts where natural (cedis, kenkey, Accra, Kumasi), kept short.
- Spread the questions over different topics in the extracts, and do not repeat an earlier question.
- "explanation": one or two short sentences saying why the right answer is right.

Reply with JSON only:
{"questions": [{"question": "...", "options": ["...", "...", "...", "..."], "correct": 0, "explanation": "..."}]}
where "correct" is the 0-based position of the right option."""


def challenge_prompt(grade_name: str, subject: str, context: list[dict], count: int, avoid: list[str]) -> str:
    skip = ""
    if avoid:
        skip = "\n\nQuestions already written (write different ones):\n" + "\n".join(f"- {q}" for q in avoid)
    return (
        f"Class: {grade_name}\nSubject: {subject}\nWrite {count} questions.\n\n"
        f"Curriculum extracts:\n{format_context(context)}{skip}"
    )


def _clean(text) -> str:
    return " ".join(str(text or "").split())


def parse_questions(raw: str, rng: random.Random | None = None) -> list[dict]:
    """The usable questions in the model's reply: four distinct options and a valid answer. Bad
    ones are dropped (never repaired by guessing). Options are shuffled so the right answer is not
    always where the model likes to put it."""
    rng = rng or random
    match = re.search(r"\{.*\}", (raw or "").strip(), re.S)
    if not match:
        return []
    try:
        items = json.loads(match.group(0)).get("questions", [])
    except (ValueError, AttributeError):
        return []
    out = []
    for item in items if isinstance(items, list) else []:
        if not isinstance(item, dict):
            continue
        question = _clean(item.get("question"))
        options = [_clean(o) for o in item.get("options") or []]
        correct = item.get("correct")
        if (
            not question
            or len(options) != 4
            or not all(options)
            or len({o.lower() for o in options}) != 4
            or not isinstance(correct, int)
            or isinstance(correct, bool)
            or not 0 <= correct < 4
        ):
            continue
        right = options[correct]
        rng.shuffle(options)
        out.append(
            {
                "question": question[:400],
                "options": [o[:200] for o in options],
                "correct": options.index(right),
                "explanation": _clean(item.get("explanation"))[:400],
            }
        )
    return out


def add_new(have: list[dict], more: list[dict], limit: int) -> list[dict]:
    """`more` appended to `have`, skipping repeats of a question already there, up to `limit`."""
    seen = {q["question"].lower() for q in have}
    for q in more:
        if len(have) >= limit:
            break
        if q["question"].lower() not in seen:
            seen.add(q["question"].lower())
            have.append(q)
    return have
