const jobs = new Map<symbol, string>();
const listeners = new Set<() => void>();
export function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function current() {
  return Array.from(jobs.values()).at(-1) || "";
}
function notify() {
  listeners.forEach((fn) => fn());
}
export function loading(label: string, delay = 0) {
  const key = Symbol();
  function show() {
    jobs.set(key, label);
    notify();
  }
  const timer = delay ? setTimeout(show, delay) : undefined;
  if (!delay) show();
  return () => {
    clearTimeout(timer);
    if (jobs.delete(key)) notify();
  };
}
