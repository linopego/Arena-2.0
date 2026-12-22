import assert from "node:assert/strict";
import { test } from "node:test";
import { pack, unpack } from "../src/core/backup.ts";

const entries = [
  { meta: { id: "a", name: "Natale è" }, blob: new Blob(["primo"], { type: "video/mp4" }) },
  { meta: { id: "b" }, blob: new Blob([new Uint8Array([0, 255, 10])], { type: "image/png" }) },
];
const backup = () => pack({ createdAt: 5, settings: { banks: { names: ["Mamma Mia"] } }, entries });

test("la copia si rilegge identica", async () => {
  const result = await unpack(backup());
  assert.equal(result.createdAt, 5);
  assert.deepEqual(result.settings, { banks: { names: ["Mamma Mia"] } });
  assert.deepEqual(result.entries.map((e) => e.meta), entries.map((e) => e.meta));
  assert.equal(await result.entries[0].blob.text(), "primo");
  assert.equal(result.entries[0].blob.type, "video/mp4");
  assert.deepEqual([...new Uint8Array(await result.entries[1].blob.arrayBuffer())], [0, 255, 10]);
});

test("una copia tagliata o un altro file vengono rifiutati", async () => {
  const file = backup();
  await assert.rejects(unpack(file.slice(0, file.size - 1)), /incompleta/);
  await assert.rejects(unpack(file.slice(0, 40)), /incompleta/);
  await assert.rejects(unpack(new Blob(["ciao, sono un altro file"])), /non è una copia/);
});
