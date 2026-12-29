import { useRef, useState } from "react";
import { LogOut, UserRound, X } from "lucide-react";
import { request } from "./network";

export default function Logout({
  user,
  name,
  indoor = false,
}: {
  user: string;
  name: string;
  indoor?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [confirm, ask] = useState(false);
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  function open() {
    fail("");
    ask(!indoor);
    dialog.current?.showModal();
  }
  async function logout() {
    wait(true);
    try {
      await request("logout", { player: user });
    } catch (e) {
      if ((e as { status?: number }).status !== 401) {
        fail("Couldn’t log out. Check your connection and try again.");
        wait(false);
        return;
      }
    }
    try {
      (
        window.TurfGPS as { hype?: (enabled: boolean) => void } | undefined
      )?.hype?.(false);
      localStorage.removeItem("hype-alerts:" + user);
      for (const key of Object.keys(localStorage)) {
        if (
          key === "turf-demo-v3" ||
          key.startsWith("sketch:") ||
          ["gym-open:", "gym-pending:", "gym-v1:"].some(
            (prefix) => key === prefix + user,
          )
        )
          localStorage.removeItem(key);
      }
      localStorage.setItem("turf-logout", user);
    } finally {
      location.replace(location.pathname);
    }
  }
  const action = (
    <>
      <LogOut size={18} />
      Log out
    </>
  );
  return (
    <>
      {indoor ? (
        <button className="round" aria-label="Your profile" onClick={open}>
          <UserRound size={20} />
        </button>
      ) : (
        <button className="logout-btn" onClick={open}>
          {action}
        </button>
      )}
      <dialog
        className="profile-dialog"
        ref={dialog}
        aria-labelledby="profile-heading"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <header>
          <h2 id="profile-heading">{confirm ? "Log out?" : "Your profile"}</h2>
          <button
            aria-label="Close"
            className="round"
            disabled={busy}
            onClick={() => dialog.current?.close()}
          >
            <X size={19} />
          </button>
        </header>
        <strong>
          {name} · #{user.slice(0, 8)}
        </strong>
        {confirm ? (
          <>
            <p>
              This signs you out of Indoor and Outdoor in this browser. Your
              saved progress stays in the database, but you can’t sign back in
              to this profile yet. Entering the same name creates a new profile.
            </p>
            <p>
              Unsynced changes, demo history and local route replays will be
              cleared.
            </p>
            {error && <p role="alert">{error}</p>}
            <button className="logout-btn" onClick={logout} disabled={busy}>
              {busy ? "Logging out…" : action}
            </button>
            <button
              className="quiet"
              disabled={busy}
              onClick={() => dialog.current?.close()}
            >
              Cancel
            </button>
          </>
        ) : (
          <>
            <p>Browser profile · Indoor and Outdoor</p>
            <button className="logout-btn" onClick={() => ask(true)}>
              {action}
            </button>
          </>
        )}
      </dialog>
    </>
  );
}
