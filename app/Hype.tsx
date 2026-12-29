import { preview } from "./hypeExamples";
import { useEffect, useRef, useState } from "react";
import { Bell, Heart, Share2, X } from "lucide-react";
import { request } from "./network";
import Athlete from "./Athlete";
import { loading } from "./actionLoading";
type Card = {
  at: number;
  voice: string;
  day: string;
  fact: string;
  caption: string;
  liked: number;
  kind: string;
};
type Feed = { voice: string; cards: Card[]; fresh?: boolean };
type Native = {
  hype?: (enabled: boolean) => void;
  hypeAlert?: (message: string) => void;
};
function native() {
  return window.TurfGPS as Native | undefined;
}
async function notify(card: Pick<Card, "caption" | "fact">) {
  const body = card.fact + "\n" + card.caption;
  if (native()?.hypeAlert) return native()?.hypeAlert?.(body);
  if (!("Notification" in window) || Notification.permission !== "granted")
    return;
  if ("serviceWorker" in navigator) {
    const reg = await navigator.serviceWorker.register("/hype-sw.js");
    await navigator.serviceWorker.ready;
    await reg.showNotification("TURF / HYPE", { body, tag: "turf-hype" });
  } else new Notification("TURF / HYPE", { body });
}
export default function Hype({
  onPlan,
  adult,
  user,
}: {
  onPlan?: () => void;
  adult: boolean;
  user: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [feed, set] = useState<Feed>(),
    [toast, pop] = useState<Card>(),
    [error, say] = useState(""),
    [alerts, toggle] = useState(false);
  const key = "hype-alerts:" + user;
  const seq = useRef(0);
  async function sync(body: Record<string, unknown> = {}) {
    const ticket = ++seq.current;
    const stop =
      body.voice || body.like ? loading("Updating HYPE", 200) : undefined;
    try {
      const data: Feed = await request("hype", body);
      if (ticket !== seq.current) return;
      set(data);
      say("");
      if (data.voice === "Off") {
        pop(undefined);
        if (localStorage.getItem(key)) enable(false);
      }
      if (data.fresh) {
        const card = data.cards[0];
        if (!ref.current?.open) pop(card);
        if (localStorage.getItem(key))
          notify(card).catch(() =>
            say("Device alerts unavailable. Your cards are still here."),
          );
      }
    } catch {
      if (ticket === seq.current) say("Couldn’t sync HYPE. Try again.");
    } finally {
      stop?.();
    }
  }
  async function enable(on: boolean) {
    try {
      if (native()?.hype) native()?.hype?.(on);
      else if (on) {
        if (
          !("Notification" in window) ||
          (await Notification.requestPermission()) !== "granted"
        ) {
          say(
            "Allow notifications in device settings or use the in-app inbox.",
          );
          return;
        }
        if ("serviceWorker" in navigator)
          await navigator.serviceWorker.register("/hype-sw.js");
      }
      if (on) localStorage.setItem(key, "1");
      else localStorage.removeItem(key);
      toggle(on);
      say("");
      if (on && feed)
        await notify({
          fact: "Preview · " + preview(feed.voice).fact,
          caption: preview(feed.voice).caption,
        });
    } catch {
      say("Device alerts unavailable. The inbox still works.");
    }
  }
  useEffect(() => {
    toggle(!!localStorage.getItem(key));
    const check = () => {
      if (!document.hidden && !ref.current?.open) void sync({ check: true });
    };
    const start = setTimeout(() => {
      if (!seq.current) check();
    }, 600);
    const timer = setInterval(check, 15 * 60000);
    window.addEventListener("turf-progress", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      seq.current++;
      clearTimeout(start);
      clearInterval(timer);
      window.removeEventListener("turf-progress", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [user]);
  useEffect(() => {
    if (toast) {
      const id = setTimeout(() => pop(undefined), 7500);
      return () => clearTimeout(id);
    }
  }, [toast]);
  function open() {
    pop(undefined);
    ref.current?.showModal();
    void sync({ check: true });
  }
  async function share(c: Card, art: HTMLCanvasElement | null) {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 900;
      canvas.height = 1080;
      const ctx = canvas.getContext("2d")!;
      const color = c.kind === "outdoor" ? "#54f9d2" : "#b7ff00";
      ctx.fillStyle = "#090f0c";
      ctx.fillRect(0, 0, 900, 1080);
      ctx.fillStyle = color;
      ctx.font = "italic 64px Anton";
      ctx.fillText("TURF / HYPE.", 54, 95);
      ctx.font = "bold 30px monospace";
      ctx.fillText(c.day, 650, 85);
      if (art) ctx.drawImage(art, 150, 103, 600, 435);
      else {
        ctx.font = "136px Anton";
        ctx.fillText(c.voice.toUpperCase(), 52, 375, 790);
      }
      ctx.fillStyle = "#fff";
      ctx.font = "58px Anton";
      let line = "",
        y = 606;
      for (const word of c.caption.split(/\s+/)) {
        if (line && ctx.measureText(line + " " + word).width > 780) {
          ctx.fillText(line, 54, y, 790);
          y += 73;
          line = "";
        }
        line += (line ? " " : "") + word;
      }
      ctx.fillText(line, 54, y, 790);
      ctx.fillStyle = color;
      ctx.font = "bold 31px monospace";
      ctx.fillText(c.fact, 54, 1012, 790);
      if (window.TurfGPS?.savePng) {
        window.TurfGPS.savePng(canvas.toDataURL().split(",")[1], false);
        return;
      }
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve),
      );
      if (!blob) throw Error();
      const file = new File([blob], "TURF-HYPE.png", { type: "image/png" });
      if (navigator.canShare?.({ files: [file] }))
        await navigator.share({ files: [file] });
      else {
        const link = document.createElement("a");
        link.href = URL.createObjectURL(file);
        link.download = file.name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 5000);
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError")
        say("Sharing unavailable on this device.");
    }
  }
  const options = adult
    ? ["Off", "Bestie", "Meme Lord", "Discipline", "Desi Bro", "Savage"]
    : ["Off", "Bestie"];
  return (
    <>
      <button
        className="round hypeBell"
        aria-label="HYPE notifications"
        onClick={open}
      >
        <Bell size={19} />
        {toast || feed?.cards.length ? <i /> : null}
      </button>
      {toast && (
        <button className="hypeToast" onClick={open}>
          <b>HYPE / {toast.voice}</b>
          <strong>{toast.fact}</strong>
          {toast.caption}
        </button>
      )}
      <dialog ref={ref} className="hypeBox" aria-label="HYPE inbox">
        <div className="hypeTop">
          <b>
            HYPE<em>.</em>
          </b>
          <button
            className="round"
            aria-label="Close HYPE"
            onClick={() => ref.current?.close()}
          >
            <X />
          </button>
        </div>
        <p>
          Pick your voice. Up to two progress memes daily, 8 AM – 9 PM IST.
          Hearts help tune reminder times.
        </p>
        {adult && (
          <p>
            When enabled, Groq can write everyday updates. Milestones use
            ready-made jokes. Savage and Desi Bro include playful roasts.
          </p>
        )}
        <div className="voices">
          {options.map((v) => (
            <button
              key={v}
              aria-pressed={feed?.voice === v}
              disabled={!feed}
              onClick={() => sync({ voice: v, check: true })}
            >
              {v}
            </button>
          ))}
        </div>
        {feed && feed.voice !== "Off" && (
          <article
            key={feed.voice}
            className="hypeCard enter"
            aria-live="polite"
          >
            <small>PREVIEW / {feed.voice}</small>
            <p>{preview(feed.voice).fact}</p>
            <h3>{preview(feed.voice).caption}</h3>
          </article>
        )}
        {feed && feed.voice !== "Off" && (
          <label className="hypeSwitch">
            <input
              type="checkbox"
              checked={alerts}
              onChange={(e) => enable(e.target.checked)}
            />{" "}
            {native()?.hype
              ? "Android alerts · allow in settings"
              : "Device alerts while TURF is open"}
          </label>
        )}
        {error && (
          <button
            role="status"
            className="hypeMsg"
            onClick={() => sync({ check: true })}
          >
            {error}
          </button>
        )}
        {!feed && !error && <p>Opening inbox…</p>}
        {feed && !feed.cards.length && feed.voice === "Off" && (
          <p>Choose a voice to preview a notification.</p>
        )}
        {feed?.cards.map((c, i) => (
          <article className="hypeCard" key={c.at}>
            <small>
              {c.voice} / {c.day}
            </small>
            {!i && <Athlete sport={c.kind === "outdoor" ? 1 : undefined} />}
            <h3>{c.caption}</h3>
            <p>{c.fact}</p>
            {i === 0 &&
              ["plan", "legs", "absent", "monday"].includes(c.kind) && (
                <button
                  className="primary"
                  onClick={() => {
                    ref.current?.close();
                    if (onPlan) onPlan();
                    else window.dispatchEvent(new Event("hype-plan"));
                  }}
                >
                  View today’s workout ↗
                </button>
              )}
            <div className="voices">
              <button
                aria-label="Like this time"
                aria-pressed={!!c.liked}
                disabled={!!c.liked}
                onClick={() => sync({ like: c.at })}
              >
                <Heart size={16} /> {c.liked ? "Liked" : "Like"}
              </button>
              <button
                onClick={(e) =>
                  share(
                    c,
                    e.currentTarget
                      .closest("article")
                      ?.querySelector("canvas") ?? null,
                  )
                }
              >
                <Share2 size={16} /> Share
              </button>
            </div>
          </article>
        ))}
      </dialog>
    </>
  );
}
