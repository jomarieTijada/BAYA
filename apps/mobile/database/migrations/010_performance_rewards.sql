CREATE TABLE learner_best_performance (
 learner_id TEXT NOT NULL REFERENCES profiles(profile_id) ON DELETE CASCADE,
 activity_id TEXT NOT NULL, percentage REAL NOT NULL CHECK(percentage BETWEEN 0 AND 100),
 PRIMARY KEY(learner_id,activity_id)
);
DROP TRIGGER achievement_star_grant;
DROP TRIGGER star_funds;
CREATE TRIGGER coin_funds BEFORE INSERT ON learner_star_transactions
 WHEN NEW.amount<0 AND COALESCE((SELECT SUM(amount) FROM learner_star_transactions WHERE learner_id=NEW.learner_id),0)+NEW.amount<0
 BEGIN SELECT RAISE(ABORT,'Insufficient coins'); END;
CREATE TRIGGER learner_opening_coins AFTER INSERT ON profiles WHEN NEW.role='learner'
 BEGIN INSERT INTO learner_star_transactions(learner_id,kind,source_id,amount,policy_version)
 VALUES(NEW.profile_id,'achievement','wallet:opening',20,2); END;
INSERT INTO learner_star_transactions(learner_id,kind,source_id,amount,policy_version)
 SELECT profile_id,'achievement','wallet:opening',20,2 FROM profiles WHERE role='learner'
 ON CONFLICT(learner_id,kind,source_id) DO NOTHING;
