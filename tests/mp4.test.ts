import assert from "node:assert/strict";
import { test } from "node:test";
import { codecString, readMovie, writeMovie, type Movie } from "../src/core/mp4.ts";

const reader = (file: Uint8Array) => async (offset: number, size: number) => file.subarray(offset, offset + size);

test("a written movie reads back with the same frames and times", async () => {
  const matrix = new Uint8Array(36);
  const source: Movie = { timescale: 1000, duration: 0.2, video: { codec: "", description: new Uint8Array(), matrix, samples: [] }, audio: null };
  const frames = [1, 2, 3, 4, 5].map((n) => ({ data: new Uint8Array(n).fill(n), key: n === 1 || n === 4, time: [0, 0.04, 0.09, 0.12, 0.16][n - 1] }));
  const parts = writeMovie(source, { width: 1920, height: 1080, description: new Uint8Array([1, 100, 0, 40]), frameTime: 0.04, frames }, []);
  const file = new Uint8Array(await new Blob(parts as BlobPart[]).arrayBuffer());
  const { video, audio, duration } = await readMovie(file.length, reader(file));
  assert.equal(duration, 0.2);
  assert.equal(audio, null);
  assert.equal(video.codec, "avc1.640028");
  assert.deepEqual(video.samples.map((s) => s.key), [true, false, false, true, false]);
  assert.deepEqual(video.samples.map((s) => +s.time.toFixed(3)), [0, 0.04, 0.09, 0.12, 0.16]);
  for (const [i, s] of video.samples.entries()) assert.deepEqual(file.slice(s.offset, s.offset + s.size), frames[i].data);
});

test("files that are not a plain MP4 are refused", async () => {
  const junk = new Uint8Array(64).fill(7);
  await assert.rejects(readMovie(junk.length, reader(junk)));
});

test("HEVC codec string", () => {
  const d = new Uint8Array([1, 0x02, 0x20, 0, 0, 0, 0xb0, 0, 0, 0, 0, 0, 153]);
  assert.equal(codecString("hvc1", d), "hvc1.2.4.L153.b0");
});
