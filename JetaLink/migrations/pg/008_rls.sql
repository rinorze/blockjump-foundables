-- Tenant isolation by row-level security. PostgreSQL only (no SQLite equivalent).
-- "@SCHEMA@" is replaced by core/pg.py with the quoted schema name before execution.
--
-- Trust model
--   * The owner role (migrations) owns the tables and is NOT subject to RLS (no FORCE).
--   * The application connects as jetalink_app: no BYPASSRLS, no ownership, no DDL.
--   * Background workers connect as jetalink_worker: the only role allowed to call set_system().
--   * The tenant context is two transaction-local settings, jetalink.uid and jetalink.sig. The
--     signature is sha256(secret || kind || value || transaction time || backend pid) where the
--     secret lives in jl_private, unreadable by the app role. Only the SECURITY DEFINER functions
--     can mint a valid signature, so `SET jetalink.uid = ...` or set_config() by the app is
--     ignored: actor() returns NULL and every policy denies.
--   * Public verification uses a separate, narrower SECURITY DEFINER door: open_verification().

CREATE TABLE jl_private(k TEXT PRIMARY KEY, v TEXT NOT NULL);
INSERT INTO jl_private
  VALUES('ctx_key', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''));
REVOKE ALL ON jl_private FROM PUBLIC;

-- ---------------------------------------------------------------- context
CREATE FUNCTION ctx_sig(kind text, val text) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, @SCHEMA@, pg_temp AS $$
  SELECT encode(sha256(convert_to(
    (SELECT v FROM jl_private WHERE k = 'ctx_key') || ':' || kind || ':' || val || ':' ||
    transaction_timestamp()::text || ':' || pg_backend_pid()::text, 'UTF8')), 'hex')
$$;

CREATE FUNCTION set_actor(uid bigint) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, @SCHEMA@, pg_temp AS $$
BEGIN
  IF uid IS NULL THEN
    PERFORM set_config('jetalink.uid', '', true);
    PERFORM set_config('jetalink.sig', '', true);
  ELSE
    PERFORM set_config('jetalink.uid', uid::text, true);
    PERFORM set_config('jetalink.sig', ctx_sig('uid', uid::text), true);
  END IF;
END $$;

CREATE FUNCTION actor() RETURNS bigint
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, @SCHEMA@, pg_temp AS $$
  SELECT CASE WHEN coalesce(current_setting('jetalink.uid', true), '') <> ''
              AND current_setting('jetalink.sig', true) = ctx_sig('uid', current_setting('jetalink.uid', true))
         THEN current_setting('jetalink.uid', true)::bigint END
$$;

CREATE FUNCTION set_system() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, @SCHEMA@, pg_temp AS $$
BEGIN
  IF session_user <> 'jetalink_worker' THEN
    RAISE EXCEPTION 'system context is reserved for the worker role' USING ERRCODE = '42501';
  END IF;
  PERFORM set_config('jetalink.sys', '1', true);
  PERFORM set_config('jetalink.syssig', ctx_sig('sys', '1'), true);
END $$;

CREATE FUNCTION is_system() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, @SCHEMA@, pg_temp AS $$
  SELECT coalesce(current_setting('jetalink.sys', true), '') = '1'
     AND current_setting('jetalink.syssig', true) = ctx_sig('sys', '1')
$$;

-- Public verification: the one narrow door. It opens read access to exactly one current credential,
-- found by its unguessable public id, for the rest of the transaction. See docs/PostgreSQL.md.
CREATE FUNCTION open_verification(pid text) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, @SCHEMA@, pg_temp AS $$
DECLARE cid bigint;
BEGIN
  SELECT id INTO cid FROM credentials WHERE public_id = pid AND current > 0;
  IF cid IS NULL THEN
    PERFORM set_config('jetalink.vscope', '', true);
    PERFORM set_config('jetalink.vsig', '', true);
    RETURN NULL;
  END IF;
  PERFORM set_config('jetalink.vscope', cid::text, true);
  PERFORM set_config('jetalink.vsig', ctx_sig('verify', cid::text), true);
  RETURN cid;
END $$;

CREATE FUNCTION vscope() RETURNS bigint
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, @SCHEMA@, pg_temp AS $$
  SELECT CASE WHEN coalesce(current_setting('jetalink.vscope', true), '') <> ''
              AND current_setting('jetalink.vsig', true) = ctx_sig('verify', current_setting('jetalink.vscope', true))
         THEN current_setting('jetalink.vscope', true)::bigint END
$$;

-- ---------------------------------------------------------------- who the actor is
CREATE FUNCTION is_platform() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, @SCHEMA@, pg_temp AS $$
  SELECT EXISTS(SELECT 1 FROM user_roles WHERE uid = actor() AND role IN ('platform_admin', 'platform_auditor'))
$$;

CREATE FUNCTION my_person() RETURNS bigint
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, @SCHEMA@, pg_temp AS $$
  SELECT person FROM users WHERE id = actor()
$$;

-- Institutions whose records the actor may work with: staff roles there, plus every unit below an
-- institution where the actor is administrator or auditor (mirrors credentials.can_read).
CREATE FUNCTION my_institutions() RETURNS SETOF bigint
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, @SCHEMA@, pg_temp AS $$
  WITH RECURSIVE below(id) AS (
    SELECT institution FROM user_roles WHERE uid = actor() AND role IN ('inst_admin', 'auditor')
    UNION
    SELECT i.id FROM institutions i JOIN below b ON i.parent = b.id
  )
  SELECT institution FROM user_roles
    WHERE uid = actor() AND role IN ('inst_admin', 'issuer', 'approver', 'verifier', 'auditor')
  UNION SELECT id FROM below
$$;

CREATE FUNCTION receiving_institutions() RETURNS SETOF bigint
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, @SCHEMA@, pg_temp AS $$
  SELECT institution FROM user_roles WHERE uid = actor() AND role IN ('verifier', 'inst_admin')
$$;

-- ---------------------------------------------------------------- relations used by policies
-- These read the tables as owner, so a policy on one table never recurses into another.
CREATE FUNCTION owns_credential(cid bigint) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, @SCHEMA@, pg_temp AS $$
  SELECT EXISTS(SELECT 1 FROM credentials WHERE id = cid AND institution IN (SELECT my_institutions()))
$$;

CREATE FUNCTION holds_credential(cid bigint) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, @SCHEMA@, pg_temp AS $$
  SELECT EXISTS(SELECT 1 FROM credentials WHERE id = cid AND holder = my_person())
$$;

CREATE FUNCTION shared_credentials() RETURNS SETOF bigint
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, @SCHEMA@, pg_temp AS $$
  SELECT s.credential FROM shares s JOIN share_recipients r ON r.share = s.id
   WHERE r.institution IN (SELECT receiving_institutions()) AND s.revoked IS NULL
  UNION
  SELECT credential FROM reliances WHERE institution IN (SELECT receiving_institutions())
$$;

CREATE FUNCTION inbound_share(sid bigint) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, @SCHEMA@, pg_temp AS $$
  SELECT EXISTS(SELECT 1 FROM share_recipients WHERE share = sid AND institution IN (SELECT receiving_institutions()))
$$;

CREATE FUNCTION share_in_scope(sid bigint) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, @SCHEMA@, pg_temp AS $$
  SELECT EXISTS(SELECT 1 FROM shares WHERE id = sid AND credential = vscope())
$$;

CREATE FUNCTION share_is_mine(sid bigint) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, @SCHEMA@, pg_temp AS $$
  SELECT EXISTS(SELECT 1 FROM shares WHERE id = sid AND holds_credential(credential))
$$;

CREATE FUNCTION reliance_credential_owned(rid bigint) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, @SCHEMA@, pg_temp AS $$
  SELECT EXISTS(SELECT 1 FROM reliances WHERE id = rid AND owns_credential(credential))
$$;

CREATE FUNCTION reliance_relying(rid bigint) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, @SCHEMA@, pg_temp AS $$
  SELECT EXISTS(SELECT 1 FROM reliances WHERE id = rid AND institution IN (SELECT my_institutions()))
$$;

-- Nothing here is callable by PUBLIC. core/pg.grant_roles() grants EXECUTE to the app and worker roles
-- on everything except ctx_sig (it would let the app mint signatures) and set_system (worker only).
REVOKE ALL ON FUNCTION ctx_sig(text, text), set_actor(bigint), actor(), set_system(), is_system(),
  open_verification(text), vscope(), is_platform(), my_person(), my_institutions(),
  receiving_institutions(), owns_credential(bigint), holds_credential(bigint), shared_credentials(),
  inbound_share(bigint), share_in_scope(bigint), share_is_mine(bigint),
  reliance_credential_owned(bigint), reliance_relying(bigint) FROM PUBLIC;

-- ---------------------------------------------------------------- policies
ALTER TABLE credentials ENABLE ROW LEVEL SECURITY;
CREATE POLICY credentials_staff ON credentials FOR ALL
  USING (is_system() OR institution IN (SELECT my_institutions()))
  WITH CHECK (is_system() OR institution IN (SELECT my_institutions()));
CREATE POLICY credentials_read ON credentials FOR SELECT
  USING (is_platform() OR holder = my_person() OR id = vscope()
         OR id IN (SELECT shared_credentials()));

ALTER TABLE credential_versions ENABLE ROW LEVEL SECURITY;
CREATE POLICY versions_staff ON credential_versions FOR ALL
  USING (is_system() OR owns_credential(credential))
  WITH CHECK (is_system() OR owns_credential(credential));
CREATE POLICY versions_read ON credential_versions FOR SELECT
  USING (is_platform() OR holds_credential(credential) OR credential = vscope());

ALTER TABLE credential_drafts ENABLE ROW LEVEL SECURITY;
CREATE POLICY drafts_staff ON credential_drafts FOR ALL
  USING (is_system() OR owns_credential(credential))
  WITH CHECK (is_system() OR owns_credential(credential));
CREATE POLICY drafts_read ON credential_drafts FOR SELECT USING (is_platform());

ALTER TABLE shares ENABLE ROW LEVEL SECURITY;
CREATE POLICY shares_holder ON shares FOR ALL
  USING (is_system() OR holds_credential(credential))
  WITH CHECK (is_system() OR holds_credential(credential));
CREATE POLICY shares_read ON shares FOR SELECT
  USING (credential = vscope() OR inbound_share(id));

ALTER TABLE share_recipients ENABLE ROW LEVEL SECURITY;
CREATE POLICY recipients_holder ON share_recipients FOR ALL
  USING (is_system() OR share_is_mine(share))
  WITH CHECK (is_system() OR share_is_mine(share));
CREATE POLICY recipients_read ON share_recipients FOR SELECT
  USING (institution IN (SELECT receiving_institutions()) OR share_in_scope(share));

ALTER TABLE reliances ENABLE ROW LEVEL SECURITY;
CREATE POLICY reliances_relying ON reliances FOR ALL
  USING (is_system() OR institution IN (SELECT my_institutions()))
  WITH CHECK (is_system() OR institution IN (SELECT my_institutions()));
CREATE POLICY reliances_read ON reliances FOR SELECT
  USING (is_platform() OR owns_credential(credential));

ALTER TABLE reliance_reviews ENABLE ROW LEVEL SECURITY;
CREATE POLICY reviews_both ON reliance_reviews FOR ALL
  USING (is_system() OR reliance_relying(reliance) OR reliance_credential_owned(reliance))
  WITH CHECK (is_system() OR reliance_relying(reliance) OR reliance_credential_owned(reliance));
CREATE POLICY reviews_read ON reliance_reviews FOR SELECT USING (is_platform());

ALTER TABLE correction_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY corrections_staff ON correction_requests FOR ALL
  USING (is_system() OR owns_credential(credential))
  WITH CHECK (is_system() OR owns_credential(credential));
CREATE POLICY corrections_holder ON correction_requests FOR ALL
  USING (holds_credential(credential)) WITH CHECK (holds_credential(credential));
CREATE POLICY corrections_read ON correction_requests FOR SELECT USING (is_platform());

ALTER TABLE templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY templates_staff ON templates FOR ALL
  USING (is_system() OR institution IN (SELECT my_institutions()))
  WITH CHECK (is_system() OR institution IN (SELECT my_institutions()));
CREATE POLICY templates_read ON templates FOR SELECT USING (is_platform());

ALTER TABLE anchor_jobs ENABLE ROW LEVEL SECURITY;
CREATE POLICY anchor_staff ON anchor_jobs FOR ALL
  USING (is_system() OR owns_credential(credential))
  WITH CHECK (is_system() OR owns_credential(credential));
CREATE POLICY anchor_read ON anchor_jobs FOR SELECT USING (is_platform());

-- Verification log: written by the verification door, read by the holder and the issuer.
ALTER TABLE verification_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY vlog_scope ON verification_events FOR ALL
  USING (is_system() OR credential = vscope() OR owns_credential(credential))
  WITH CHECK (is_system() OR credential = vscope() OR owns_credential(credential));
CREATE POLICY vlog_read ON verification_events FOR SELECT
  USING (is_platform() OR holds_credential(credential));
