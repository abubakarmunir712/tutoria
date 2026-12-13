-- New accounts start with no credits. Overwrites any welcome amount saved earlier; the admin can
-- still set one again under Credits and billing.
INSERT INTO "Setting" ("key", "value", "updatedAt")
VALUES ('signupBonusCredits', '0', now())
ON CONFLICT ("key") DO UPDATE SET "value" = '0', "updatedAt" = now();
