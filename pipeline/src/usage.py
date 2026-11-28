"""
Token accounting for one request.

The tutor server bills learners in credits, so every model call reports what it used. Providers
call `record()` after each call; the endpoint wraps its work in `collecting()` and returns the
entries with its response. Calls made outside a request (ingest scripts, tests) are not recorded.

`input_tokens` is the whole prompt, *including* `cached_tokens` (the part the provider served from
its prompt cache at a lower price). `output_tokens` includes reasoning ("thinking") tokens, which
both providers bill as output.
"""

from contextlib import contextmanager
from contextvars import ContextVar
from dataclasses import asdict, dataclass

CHARS_PER_TOKEN = 4
# Rough audio sizes, used only when a provider does not report usage (flagged `estimated`).
STT_TOKENS_PER_SECOND = 17  # gpt-4o transcribe bills about $0.003 per minute of speech
STT_BYTES_PER_SECOND = 16_000  # a phone's AAC recording
TTS_TOKENS_PER_SECOND = 21  # gpt-4o-mini-tts bills about $0.015 per minute of speech
PCM_BYTES_PER_SECOND = 48_000  # 24 kHz, 16-bit, mono


@dataclass
class UsageEntry:
    model: str
    kind: str  # 'chat' | 'transcribe' | 'speech'
    input_tokens: int = 0
    output_tokens: int = 0
    cached_tokens: int = 0
    estimated: bool = False


class UsageCollector:
    def __init__(self) -> None:
        self.entries: list[UsageEntry] = []

    def as_list(self) -> list[dict]:
        return [asdict(e) for e in self.entries]


_current: ContextVar[UsageCollector | None] = ContextVar("usage_collector", default=None)


@contextmanager
def collecting():
    collector = UsageCollector()
    token = _current.set(collector)
    try:
        yield collector
    finally:
        _current.reset(token)


def record(entry: UsageEntry) -> None:
    collector = _current.get()
    if collector is not None:
        collector.entries.append(entry)


def estimate_tokens(text: str) -> int:
    return max(1, len(text) // CHARS_PER_TOKEN) if text else 0


def _n(value) -> int:
    return int(value) if isinstance(value, (int, float)) else 0


def from_openai(model: str, kind: str, usage) -> UsageEntry | None:
    """A chat completion's `usage`, or a transcription's (`input_tokens`/`output_tokens`)."""
    if usage is None:
        return None
    prompt = _n(getattr(usage, "prompt_tokens", None)) or _n(getattr(usage, "input_tokens", None))
    output = _n(getattr(usage, "completion_tokens", None)) or _n(getattr(usage, "output_tokens", None))
    details = getattr(usage, "prompt_tokens_details", None) or getattr(usage, "input_token_details", None)
    cached = _n(getattr(details, "cached_tokens", None)) if details else 0
    if not prompt and not output:
        return None
    return UsageEntry(model, kind, prompt, output, min(cached, prompt))


def from_gemini(model: str, kind: str, response) -> UsageEntry | None:
    meta = getattr(response, "usage_metadata", None)
    if meta is None:
        return None
    prompt = _n(getattr(meta, "prompt_token_count", None)) + _n(getattr(meta, "tool_use_prompt_token_count", None))
    output = _n(getattr(meta, "candidates_token_count", None)) + _n(getattr(meta, "thoughts_token_count", None))
    cached = _n(getattr(meta, "cached_content_token_count", None))
    if not prompt and not output:
        return None
    return UsageEntry(model, kind, prompt, output, min(cached, prompt))
