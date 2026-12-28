import { test } from "node:test";
import assert from "node:assert/strict";
import { empty, advance, gap, replayNative } from "./app/tracking.ts";

function move(track, sec, meters, sport = 0, accuracy = 4) {
  return advance(
    track,
    { time: 1000 * sec, xy: [18.52 + meters / 111195, 73.85], accuracy },
    sport,
    1000 * sec,
  );
}
const start = move(empty(), 0, 0);
test("no territory from a single fix, jitter, poor accuracy or a jump", () => {
  assert.equal(start.cells.length, 0);
  for (const next of [
    move(start, 2, 3),
    move(start, 5, 11, 0, 50),
    move(start, 2, 60),
  ]) {
    assert.equal(next.meters, 0);
    assert.equal(next.cells.length, 0);
  }
});
test("walk/run/cycle speed filters and incremental path coverage", () => {
  for (const [i, speed] of [2, 6, 14].entries()) {
    const t = move(start, 10, 10 * speed, i);
    assert.ok(Math.abs(t.meters - speed * 10) < 1);
    assert.ok(t.cells.length > 0);
    if (i > 0) assert.equal(move(start, 10, 10 * speed, i - 1).meters, 0);
  }
});
test("out and back counts distance twice but only claims each cell once", () => {
  const there = move(start, 15, 150, 2);
  const back = move(there, 30, 0, 2);
  assert.ok(there.cells.length >= 3);
  assert.deepEqual(there.cells, back.cells);
  assert.ok(Math.abs(back.meters - 300) < 1);
});
test("pause and signal loss never connect distant points", () => {
  const t = move(start, 5, 10);
  for (const next of [move(gap(t, "paused"), 9, 50), move(t, 40, 50)]) {
    assert.equal(next.meters, t.meters);
    assert.equal(next.segments.length, 2);
    assert.deepEqual(next.cells, t.cells);
  }
});
test("Kolhapur coarse fix is visible without scoring and precise recovery starts a new segment", () => {
  const xy = [16.705, 74.243];
  const fix = (time, accuracy) => ({ time, accuracy, xy });
  const coarse = advance(empty(), fix(1000, 450), 0, 1000);
  assert.deepEqual(coarse.approximate.xy, xy);
  assert.equal(coarse.locked, false);
  assert.equal(coarse.cells.length, 0);
  const worse = advance(coarse, fix(2000, 1100), 0, 2000);
  assert.equal(worse.approximate.accuracy, 450);
  const good = advance(worse, fix(3000, 5), 0, 3000);
  assert.equal(good.approximate, undefined);
  assert.equal(good.locked, true);
  assert.equal(good.meters, 0);
  const lost = advance(good, fix(4000, 120), 0, 4000);
  const back = advance(
    lost,
    { ...fix(5000, 8), xy: [16.708, 74.241] },
    0,
    5000,
  );
  assert.equal(back.meters, 0);
  assert.equal(back.segments.length, 2);
});

test("Android screen-off batches recover distance, time and territory without counting a pause", () => {
  for (const sport of [0, 1, 2]) {
    const step = [1.5, 3, 6][sport];
    const samples = Array.from({ length: 301 }, (_, i) => [
      16.705 + (i * step) / 111195,
      74.243,
      4,
      100000 + i * 1000,
    ]);
    const batch = replayNative(empty(), samples, sport);
    const live = samples.reduce(
      (t, [lat, lng, accuracy, time]) =>
        advance(t, { xy: [lat, lng], time, accuracy }, sport, time),
      empty(),
    );
    assert.deepEqual(batch.cells, live.cells);
    assert.deepEqual(batch.segments, live.segments);
    assert.equal(batch.nativeMs, 300000);
    assert.equal(batch.meters, live.meters);
    assert.ok(batch.meters > 400);
    const paused = gap(batch, "paused");
    const result = replayNative(
      paused,
      [
        [17, 74, 4, 410000],
        [17.0001, 74, 4, 415000],
      ],
      sport,
    );
    assert.equal(result.nativeMs, 305000);
    assert.equal(result.segments.length, 2);
    assert.ok(result.meters - batch.meters < 12);
    assert.equal(batch.segments.length, 1);
  }
});
