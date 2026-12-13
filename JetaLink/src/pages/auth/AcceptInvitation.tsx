import { Article } from "../../Library";
import { useState } from "react";
import { api, useApp } from "../../model";
export default function AcceptInvitation() {
  const { t, w, run, busy } = useApp();
  const [done, set] = useState(false);
  return (
    <Article
      page="accept"
      notes={[
        w("accept"),
        t(
          "Set your username and a password of at least 12 characters. Your invitation determines your office and permissions.",
          "Zgjidh emrin dhe fjalëkalimin me të paktën 12 karaktere. Ftesa përcakton zyrën dhe lejet.",
        ),
      ]}
    >
      {" "}
      <form
        className="join"
        onSubmit={(e) => {
          e.preventDefault();
          const data = Object.fromEntries(new FormData(e.currentTarget));
          run(async () => {
            await api("accept", data);
            set(true);
          });
        }}
      >
        {done ? (
          <p role="status">
            {t(
              "Account created. Sign in to continue.",
              "Llogaria u krijua. Hyr për të vazhduar.",
            )}
          </p>
        ) : (
          <>
            <label>
              {t("Invitation code", "Kodi i ftesës")}
              <input name="token" autoComplete="off" type="password" required />
            </label>
            <label>
              {t("Username", "Përdoruesi")}
              <input
                name="handle"
                autoComplete="username"
                required
                minLength={3}
                maxLength={40}
              />
            </label>
            <label>
              {t("New password", "Fjalëkalimi i ri")}
              <input
                type="password"
                autoComplete="new-password"
                name="password"
                required
                minLength={12}
                maxLength={128}
              />
            </label>
            <button className="primary" disabled={busy}>
              {w("accept")}
            </button>
          </>
        )}
      </form>
    </Article>
  );
}
