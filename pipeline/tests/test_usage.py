import sys
import unittest
from pathlib import Path
from types import SimpleNamespace as NS

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

from usage import collecting, estimate_tokens, from_gemini, from_openai, record, UsageEntry  # noqa: E402


class OpenAiUsage(unittest.TestCase):
    def test_chat_usage_with_cached_tokens(self):
        usage = NS(prompt_tokens=2000, completion_tokens=300, prompt_tokens_details=NS(cached_tokens=1200))
        e = from_openai("gpt-4.1-mini", "chat", usage)
        self.assertEqual((e.input_tokens, e.output_tokens, e.cached_tokens), (2000, 300, 1200))
        self.assertFalse(e.estimated)

    def test_transcription_usage_uses_input_output_names(self):
        usage = NS(input_tokens=500, output_tokens=40, input_token_details=NS(audio_tokens=480))
        e = from_openai("gpt-4o-mini-transcribe", "transcribe", usage)
        self.assertEqual((e.input_tokens, e.output_tokens, e.cached_tokens), (500, 40, 0))

    def test_cached_never_exceeds_input(self):
        usage = NS(prompt_tokens=100, completion_tokens=5, prompt_tokens_details=NS(cached_tokens=900))
        self.assertEqual(from_openai("m", "chat", usage).cached_tokens, 100)

    def test_missing_usage_is_none(self):
        self.assertIsNone(from_openai("m", "chat", None))
        self.assertIsNone(from_openai("m", "chat", NS(prompt_tokens=0, completion_tokens=0)))


class GeminiUsage(unittest.TestCase):
    def test_thinking_tokens_count_as_output(self):
        meta = NS(prompt_token_count=1500, candidates_token_count=200, thoughts_token_count=300,
                  cached_content_token_count=500, tool_use_prompt_token_count=None)
        e = from_gemini("gemini-2.5-flash", "chat", NS(usage_metadata=meta))
        self.assertEqual((e.input_tokens, e.output_tokens, e.cached_tokens), (1500, 500, 500))

    def test_no_metadata(self):
        self.assertIsNone(from_gemini("m", "chat", NS(usage_metadata=None)))


class Collector(unittest.TestCase):
    def test_records_inside_a_request_only(self):
        record(UsageEntry("m", "chat", 1, 1))  # outside: ignored, no error
        with collecting() as c:
            record(UsageEntry("m", "chat", 10, 2))
            record(UsageEntry("n", "speech", 5, 7, estimated=True))
        self.assertEqual([e["model"] for e in c.as_list()], ["m", "n"])
        self.assertTrue(c.as_list()[1]["estimated"])

    def test_estimate_tokens(self):
        self.assertEqual(estimate_tokens(""), 0)
        self.assertEqual(estimate_tokens("abcdefgh"), 2)


if __name__ == "__main__":
    unittest.main()
