CREATE TABLE IF NOT EXISTS deliveries(
    review INTEGER NOT NULL REFERENCES reviews,
    alert INTEGER NOT NULL UNIQUE REFERENCES alerts,
    PRIMARY KEY(review,alert)
);
CREATE INDEX IF NOT EXISTS alert_user ON alerts(user,id);
CREATE INDEX IF NOT EXISTS activity_case ON activity(cid,id);
CREATE INDEX IF NOT EXISTS assignment_org ON assignments(org,cid);
CREATE INDEX IF NOT EXISTS verification_entry ON validations(entry,actor,id);
CREATE INDEX IF NOT EXISTS review_case ON reviews(cid,replacement);
CREATE INDEX IF NOT EXISTS issue_case ON issues(cid,resolved);
