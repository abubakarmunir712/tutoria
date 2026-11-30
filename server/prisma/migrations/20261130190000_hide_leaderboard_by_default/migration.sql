-- Children appear on the class leaderboard only once they (or their parent) choose to. Learners
-- who were already on it are taken off, so nobody's name is shown to other families by default.
UPDATE "Student" SET "hideFromLeaderboard" = true WHERE "hideFromLeaderboard" = false;
