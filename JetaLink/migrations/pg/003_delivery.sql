-- PostgreSQL equivalent of migrations/003_delivery.sql.
CREATE TABLE deliveries(
  review BIGINT NOT NULL REFERENCES reviews(id),
  alert BIGINT NOT NULL UNIQUE REFERENCES alerts(id),
  PRIMARY KEY(review,alert)
);
CREATE INDEX alert_user ON alerts("user",id);
CREATE INDEX activity_case ON activity(cid,id);
CREATE INDEX assignment_org ON assignments(org,cid);
CREATE INDEX verification_entry ON validations(entry,actor,id);
CREATE INDEX review_case ON reviews(cid,replacement);
CREATE INDEX issue_case ON issues(cid,resolved);
