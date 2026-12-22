import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

const PORT = 18787;
const base = `http://127.0.0.1:${PORT}`;
const auth = { authorization: "Bearer 123456" };
const script = fileURLToPath(new URL("../public/telecomando.mjs", import.meta.url));
let server: ReturnType<typeof spawn>;

before(async () => {
  server = spawn(process.execPath, [script], { env: { ...process.env, PORT: String(PORT), PIN: "123456" } });
  await new Promise((resolve) => server.stdout!.once("data", resolve));
});
after(() => server.kill());

const post = (path: string, body: unknown, headers: Record<string, string> = auth) =>
  fetch(base + path, { method: "POST", headers, body: JSON.stringify(body) }).then((r) => r.status);

async function listen(path: string) {
  const abort = new AbortController();
  const res = await fetch(base + path, { headers: auth, signal: abort.signal });
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
  let text = "";
  return {
    close: () => abort.abort(),
    async next(type: string) {
      for (;;) {
        const end = text.indexOf("\n");
        if (end < 0) {
          text += (await reader.read()).value ?? "";
          continue;
        }
        const message = JSON.parse(text.slice(0, end));
        text = text.slice(end + 1);
        if (message.t === type) return message;
      }
    },
  };
}

test("il comando del telefono arriva al pannello e lo stato torna al telefono", async () => {
  assert.equal(await post("/cmd", { k: "stop" }), 503); // pannello chiuso
  const panel = await listen("/panel");
  assert.equal(await post("/state", { bpm: 124 }), 204);
  const phone = await listen("/phone");
  assert.equal((await phone.next("state")).state.bpm, 124);
  assert.equal((await panel.next("phones")).count, 1);
  assert.equal(await post("/cmd", { k: "blackout", on: true }), 204);
  assert.deepEqual((await panel.next("cmd")).cmd, { k: "blackout", on: true });
  panel.close();
  phone.close();
});

test("senza PIN giusto non si entra e dopo cinque errori ci si ferma", async () => {
  const codes = [];
  for (let i = 0; i < 6; i++) codes.push(await post("/cmd", {}, { authorization: "Bearer 000000" }));
  assert.deepEqual(codes, [401, 401, 401, 401, 401, 429]);
  assert.equal(await post("/cmd", {}), 429);
});
