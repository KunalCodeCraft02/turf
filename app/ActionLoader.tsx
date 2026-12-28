"use client";
import { useEffect, useRef, useSyncExternalStore } from "react";
import Athlete from "./Athlete";
import { current, subscribe, loading } from "./actionLoading";
export function Waiting({ label }: { label: string }) {
  useEffect(() => loading(label), [label]);
  return null;
}
export default function ActionLoader() {
  const label = useSyncExternalStore(subscribe, current, () => "");
  const ref = useRef<HTMLDialogElement>(null);
  const visible = !!label;
  useEffect(() => {
    if (!visible) return;
    const modal = ref.current!;
    modal.showModal();
    return () => modal.close();
  }, [visible]);
  return (
    <dialog
      ref={ref}
      className="action-loader"
      aria-label={label}
      onCancel={(e) => e.preventDefault()}
    >
      {visible && (
        <div role="status">
          <Athlete sport={1} />
          <strong>{label}…</strong>
        </div>
      )}
    </dialog>
  );
}
