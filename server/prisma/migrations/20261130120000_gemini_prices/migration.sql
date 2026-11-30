-- Gemini prices read from https://ai.google.dev/gemini-api/docs/pricing on 2026-11-30 (Standard tier,
-- USD per 1M tokens). Only rows still marked "check price" are touched, so a price an admin has
-- already confirmed or changed is left alone.
--
-- gemini-3.5-flash-lite : input 0.30 (text/image/video/audio), output 2.50 incl. thinking, cached 0.03
-- gemini-3.8-flash-lite-tts : text in 0.50, audio out 6.00 until 2026-12-31; 1.00 and 12.00 from 2027-01-01
-- gemini-2.5-flash : deprecated; from 2026-12-01 Google routes it to 3.5 Flash-Lite at those rates
INSERT INTO "AiModel" ("id","provider","model","label","kind","inputPerM","outputPerM","cachedPerM","needsReview","updatedAt") VALUES
 (gen_random_uuid(),'gemini','gemini-3.5-flash-lite','Gemini 3.5 Flash-Lite','CHAT',0.30,2.50,0.03,false,now()),
 (gen_random_uuid(),'gemini','gemini-3.8-flash-lite-tts','Gemini 3.8 Flash-Lite TTS (rises to 1.00 / 12.00 on 1 Jan 2027)','SPEECH',0.50,6.00,0,false,now())
ON CONFLICT ("model") DO UPDATE SET
  "inputPerM" = EXCLUDED."inputPerM", "outputPerM" = EXCLUDED."outputPerM", "cachedPerM" = EXCLUDED."cachedPerM",
  "label" = EXCLUDED."label", "needsReview" = false, "updatedAt" = now()
WHERE "AiModel"."needsReview" = true;

UPDATE "AiModel" SET "label" = 'Gemini 2.5 Flash (deprecated, billed as 3.5 Flash-Lite from 1 Dec 2026)',
  "inputPerM" = 0.30, "outputPerM" = 2.50, "cachedPerM" = 0.03, "needsReview" = false, "updatedAt" = now()
WHERE "model" = 'gemini-2.5-flash' AND "needsReview" = true;
