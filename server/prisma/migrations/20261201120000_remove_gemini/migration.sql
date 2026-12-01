-- Everything now runs on OpenAI: drop the Gemini price rows. Past usage keeps the price it was
-- billed at (stored on each usage row), so history is unchanged.
DELETE FROM "AiModel" WHERE "provider" = 'gemini' OR "model" LIKE 'gemini-%';
