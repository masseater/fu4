import { createHash } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const open = (file) => {
  const holder = { exports: {} };
  process.dlopen(holder, path.resolve(file));
  return holder.exports;
};
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex").slice(0, 16);

const root = mkdtempSync(path.join(tmpdir(), "darwin-check-"));
const text = "on: push\njobs:\n  a:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo \"$HOME\"\n";
const paths = Array.from({ length: 400 }, (_, index) => `w${index}.yml`);
for (const name of paths) writeFileSync(path.join(root, name), text.repeat(20));

const fu4 = open(process.argv[2] ?? "fu4.node");
console.log("exports", Object.keys(fu4).join(" "));
console.log("parseText", hash(fu4.parseText(text)));
console.log("parseScript", hash(fu4.parseScript("bash", "for x in 1 2; do echo $x; done")));
const parsed = fu4.parsePaths(root, paths, {
  traceparent: "00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01",
});
console.log("parsePaths", parsed.length, hash(Buffer.concat(parsed.map(({ source }) => source))));
const before = performance.now();
await fu4.flushTelemetry();
console.log("flushTelemetry", Math.round(performance.now() - before), "ms");
try {
  fu4.parseScript("no such language", "");
} catch (error) {
  console.log("error", error.message);
}

const plugin = open(process.argv[3] ?? "plugin.node");
console.log("plugin", plugin.vpaLintframeVersion(), plugin.rules());
const input = (files) => Buffer.from(JSON.stringify({ root, files, read: { documents: [] } }));
const calls = JSON.stringify([{ name: "workflow-name", options: null }]);
console.log("check", plugin.check(input([{ path: "a.yml", text }]), calls));
try {
  console.log("not caught", plugin.check(input([{ path: "panic.yml", text }]), calls));
  process.exitCode = 1;
} catch (error) {
  console.log("caught", error.message);
}
console.log("again", plugin.check(input([{ path: "a.yml", text }]), calls));
