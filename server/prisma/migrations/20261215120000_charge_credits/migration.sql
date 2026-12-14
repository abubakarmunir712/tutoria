-- Credits are charged: an account with no credits cannot use the tutor until it pays or redeems a
-- code. The admin can still switch this off under Credits and billing.
INSERT INTO "Setting" ("key", "value", "updatedAt")
VALUES ('creditsEnforced', '1', now())
ON CONFLICT ("key") DO UPDATE SET "value" = '1', "updatedAt" = now();
