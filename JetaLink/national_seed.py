"""Fictional multi-institution scenario for the national credential engine.

Every institution, person and credential here is fictional. The three authorities
are bootstrapped as the pilot's root of trust; a real deployment needs them to be
designated by law, which this script cannot do. Never runs in the pilot profile.
"""

import secrets
from datetime import date, timedelta
from pathlib import Path
from core import settings, credentials as cr, db, service as svc, models as m
from core.auth import password
from core.db import connect, one

BOOTSTRAP = "Bootstrap designation for the fictional pilot. A real authority must be designated by law."


def national():
    if not settings.SEEDING_ALLOWED:
        raise RuntimeError("Fictional seed disabled in " + db.ENV)
    db.migrate()
    with connect(True) as c:
        if one(c, "SELECT 1 FROM institutions"):
            print("National scenario already present")
            return
        accounts = []

        def user(handle, org, person=None):
            secret = secrets.token_urlsafe(15)
            uid = c.execute(
                "INSERT INTO users(handle,password,org,person) VALUES(?,?,?,?)",
                (handle, password(secret), org, person),
            ).lastrowid
            accounts.append(f"{handle:<18} {secret:<22}")
            return one(c, "SELECT u.*,o.role,o.name AS organization FROM users u JOIN orgs o ON o.id=u.org WHERE u.id=?", uid)

        def existing(handle):
            return one(c, "SELECT u.*,o.role,o.name AS organization FROM users u JOIN orgs o ON o.id=u.org WHERE u.handle=?", handle)

        def grant_role(u, iid, *names):
            for r in names:
                c.execute("INSERT INTO user_roles VALUES(?,?,?)", (u["id"], iid, r))

        def raw_institution(code, name, kind, town, org=None, status="active"):
            if org is None:
                org = c.execute("INSERT INTO orgs(name,role) VALUES(?,'institution')", (name,)).lastrowid
            stamp = db.now()
            iid = c.execute(
                """INSERT INTO institutions(org,code,name,kind,municipality,legal_id,contact,status,created,updated)
                VALUES(?,?,?,?,?,?,?,?,?,?)""",
                (org, code, name, kind, town, "FICTIONAL-" + code, "pilot@example.invalid", status, stamp, stamp),
            ).lastrowid
            return iid, org

        # Platform operator: registers institutions, cannot grant authority.
        admin = existing("admin")
        platform, _ = raw_institution("PLATFORM", "JetaLink platform operator (Foundables)", "platform", "Prishtinë", admin["org"])
        grant_role(admin, platform, "platform_admin")
        auditor = user("auditor", c.execute("INSERT INTO orgs(name,role) VALUES('Platform audit','institution')").lastrowid)
        grant_role(auditor, platform, "platform_auditor")

        # Designated authorities: the pilot's root of trust.
        authority = {}
        for code, name, kind, handle in [
            ("EDU-AUTH", "Education Authority (fictional)", "education_authority", "edu_reviewer"),
            ("HEALTH-AUTH", "Health Licensing Authority (fictional)", "health_authority", "health_reviewer"),
            ("CIVIL-AUTH", "Civil Registration Authority (fictional)", "civil_registration_authority", "civreg_reviewer"),
        ]:
            iid, org = raw_institution(code, name, kind, "Prishtinë")
            cr.decision_row(c, iid, None, "grant", BOOTSTRAP, "designated authority (bootstrap)", None, None)
            reviewer = user(handle, org)
            grant_role(reviewer, iid, "authorization_reviewer")
            authority[kind] = reviewer

        def register(code, name, kind, town, org=None):
            if org is None:
                iid = cr.register_institution(
                    c, admin, dict(code=code, name=name, kind=kind, municipality=town,
                                   legal_id="FICTIONAL-" + code, contact="pilot@example.invalid",
                                   evidence="Fictional registration request"))
                return iid, one(c, "SELECT org FROM institutions WHERE id=?", iid)["org"]
            # An existing JetaLink office joins the register with its current accounts.
            iid, _ = raw_institution(code, name, kind, town, org, "pending_authorization")
            cr.decision_row(c, iid, None, "register", "Existing JetaLink office", "registered", admin, None)
            return iid, org

        def activate(iid, reviewer, evidence):
            cr.decide(c, reviewer, iid, dict(decision="grant", evidence=evidence, reason="Identity and mandate checked"))

        def authorize(iid, code, reviewer, evidence):
            cr.decide(c, reviewer, iid, dict(decision="grant", credential_type=code, evidence=evidence,
                                             reason="Authorized for the fictional pilot",
                                             valid_until=(date.today() + timedelta(days=365)).isoformat()))

        edu, health, civreg = (authority[k] for k in ("education_authority", "health_authority", "civil_registration_authority"))

        uni, uni_org = register("ARB-UNI", "Arbëria University (fictional)", "university", "Prishtinë")
        activate(uni, edu, "Fictional accreditation decision EDU-2026-014")
        authorize(uni, "higher_education_diploma", edu, "Fictional accreditation decision EDU-2026-014")
        u_admin, u_issuer, u_approver = (user(h, uni_org) for h in ("arb_admin", "arb_registrar", "arb_dean"))
        grant_role(u_admin, uni, "inst_admin", "auditor")
        grant_role(u_issuer, uni, "issuer")
        grant_role(u_approver, uni, "approver")

        faculty, _ = register("ARB-UNI-ENG", "Arbëria University · Faculty of Engineering (fictional)", "department", "Prishtinë")
        c.execute("UPDATE institutions SET parent=? WHERE id=?", (uni, faculty))

        vet, vet_org = register("GJK-VET", "Gjakova Vocational Centre (fictional)", "vet_provider", "Gjakovë")
        activate(vet, edu, "Fictional provider licence VET-2026-031")
        authorize(vet, "vocational_certificate", edu, "Fictional provider licence VET-2026-031")
        v_issuer = user("gjk_trainer", vet_org)
        grant_role(v_issuer, vet, "issuer", "inst_admin")

        chamber, ch_org = register("MED-CHAMBER", "Chamber of Health Professionals (fictional)", "licensing_body", "Prishtinë")
        activate(chamber, health, "Fictional mandate letter HLA-2026-002")
        authorize(chamber, "health_professional_licence", health, "Fictional mandate letter HLA-2026-002")
        ch_issuer, ch_approver = user("chamber_clerk", ch_org), user("chamber_board", ch_org)
        grant_role(ch_issuer, chamber, "issuer", "inst_admin")
        grant_role(ch_approver, chamber, "approver")

        civil = existing("civil")
        registry_office, _ = register("PRZ-CIV", "Prizren · Civil Office", "civil_registry", "Prizren", civil["org"])
        activate(registry_office, civreg, "Fictional delegation CRA-2026-007")
        authorize(registry_office, "civil_status_extract", civreg, "Fictional delegation CRA-2026-007")
        grant_role(civil, registry_office, "issuer", "inst_admin")

        clinic_user = existing("health")
        clinic, _ = register("DRINI", "Drini Clinic", "hospital", "Prizren", clinic_user["org"])
        activate(clinic, health, "Fictional facility licence HLA-2026-019")
        authorize(clinic, "medical_fitness_certificate", health, "Fictional facility licence HLA-2026-019")
        grant_role(clinic_user, clinic, "issuer", "inst_admin")

        # Receiving institutions: they verify and record reliance, they issue nothing.
        employer, emp_org = register("KODRA", "Kodra Logistics (fictional employer)", "employer", "Ferizaj")
        cr.decide(c, admin, employer, dict(decision="grant", evidence="Fictional business registration", reason="Verified receiving party"))
        hr = user("kodra_hr", emp_org)
        grant_role(hr, employer, "verifier", "inst_admin")
        social = existing("social")
        family, _ = register("FAMILY", "Family Services", "agency", "Prizren", social["org"])
        cr.decide(c, admin, family, dict(decision="grant", evidence="Existing JetaLink office", reason="Verified receiving party"))
        grant_role(social, family, "verifier")

        # A registered university still waiting for authority: it can issue nothing.
        register("DARD-UNI", "Dardana Institute (fictional, pending)", "university", "Mitrovicë")

        citizen = existing("citizen")
        lule = one(c, "SELECT ref FROM people WHERE id=?", citizen["person"])["ref"]
        other = one(c, "SELECT ref FROM people WHERE id=?", svc.person(c, m.Person(name="Arta Krasniqi", town="Ferizaj")))["ref"]

        def issue(u, iid, code, data, holder=lule, effective=None):
            return cr.issue(c, u, dict(institution=iid, credential_type=code, holder_ref=holder, data=data,
                                       effective=effective, reason="Fictional pilot issue"), svc.registry)

        def rev(cid):
            return one(c, "SELECT revision FROM credentials WHERE id=?", cid)["revision"]

        diploma = issue(u_issuer, uni, "higher_education_diploma",
                        dict(programme="BSc Computer Engineering", level="bachelor", awarded="2025-07-04", ects=240, grade="8.4"))
        cr.approve(c, u_approver, diploma, rev(diploma), True, "", svc.registry)
        issue(v_issuer, vet, "vocational_certificate",
              dict(qualification="Industrial electrician", nqf_level=4, hours=640, completed="2024-06-20"))
        issue(civil, registry_office, "civil_status_extract",
              dict(event="birth", event_date="1998-03-14", municipality="Prizren"))
        issue(clinic_user, clinic, "medical_fitness_certificate",
              dict(purpose="employment", fit=True), effective=(date.today() - timedelta(days=420)).isoformat())
        lic = issue(ch_issuer, chamber, "health_professional_licence",
                    dict(profession="nurse", scope="General ward nursing", register_no="RN-2026-0457"), holder=other)
        cr.approve(c, ch_approver, lic, rev(lic), True, "", svc.registry)
        cr.change(c, ch_issuer, lic, dict(kind="revoke", revision=rev(lic), reason="Fictional disciplinary decision DC-2026-9"), svc.registry)
        cr.approve(c, ch_approver, lic, rev(lic), True, "", svc.registry)

        # The holder shares the diploma; the employer records which version it relied on.
        token = cr.share(c, citizen, diploma, dict(fields=["holder_name", "programme", "level", "awarded"],
                                                   purpose="Job application", recipient_institution=employer, days=14))["token"]
        cr.rely(c, hr, dict(institution=employer, share_token=token, reference="HR-2026-118", purpose="Hiring decision"))
        # The university corrects the grade. The employer gets a review; nothing is cancelled.
        cr.change(c, u_issuer, diploma, dict(kind="amend", revision=rev(diploma), reason="Grade transcription error corrected",
                                             data=dict(programme="BSc Computer Engineering", level="bachelor",
                                                       awarded="2025-07-04", ects=240, grade="8.6")), svc.registry)
        cr.approve(c, u_approver, diploma, rev(diploma), True, "", svc.registry)

        if db.ENV in ("local", "review"):
            Path(".local").mkdir(exist_ok=True)
            p = Path(".local") / (Path(db.PATH).stem + "-national-accounts.txt")
            with p.open("x", encoding="utf8") as f:
                f.write("JetaLink national scenario | Fictional accounts only\n" + "\n".join(accounts) + "\n")
            print("National account file:", p)


if __name__ == "__main__":
    national()
