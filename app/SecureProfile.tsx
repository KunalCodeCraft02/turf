import { useState } from "react";
import { request } from "./network";

export default function SecureProfile({
  user,
  done,
}: {
  user: string;
  done: () => void;
}) {
  const [key] = useState(
    () =>
      "TURF-" +
      Array.from(crypto.getRandomValues(new Uint8Array(24)), (v) =>
        v.toString(16).padStart(2, "0"),
      ).join(""),
  );
  const [busy, wait] = useState(false),
    [message, say] = useState("");
  async function confirm() {
    wait(true);
    try {
      await request("newKey", { player: user, key });
      done();
    } catch {
      say("Couldn’t save the key. Reload to check your profile or try again.");
      wait(false);
    }
  }
  return (
    <main>
      <section className="screen" style={{ justifyContent: "center", gap: 16 }}>
        <small>ACCOUNT SECURITY</small>
        <h1>
          Save your
          <br />
          sign-in key<em>.</em>
        </h1>
        <p>
          Save this private key in your password manager. You’ll need it after
          logout, on another device or when your 30-day session expires.
        </p>
        <code
          style={{
            overflowWrap: "anywhere",
            background: "#171d19",
            padding: 18,
            borderRadius: 16,
            color: "#b7ff00",
            userSelect: "all",
          }}
        >
          {key}
        </code>
        <p>
          Anyone with this key can access your profile. We can’t show it again.
        </p>
        {message && <p role="status">{message}</p>}
        <button
          disabled={busy}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(key);
              say("Copied. Save it somewhere private.");
            } catch {
              say("Select and copy the key above.");
            }
          }}
        >
          Copy key
        </button>
        <button className="primary" disabled={busy} onClick={confirm}>
          I saved my key · Continue
        </button>
      </section>
    </main>
  );
}
