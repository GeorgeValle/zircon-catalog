// Test-only preload. Install before main.ts imports the HTTP handler.
// Keep the real codec and static methods (including block/unblock).
import { appendFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { mock } from "node:test";
import sharp from "sharp";

const directory = process.env.CATALOG_DATA_DIR;
if (!directory) throw new Error("Missing test directory");
const trace = join(directory, "sharp.calls");
writeFileSync(trace, "", { flag: "wx" });

const traced = new Proxy(sharp, {
  apply(target, receiver, args) {
    appendFileSync(trace, "1");
    return Reflect.apply(target, receiver, args);
  },
  construct(target, args, newTarget) {
    appendFileSync(trace, "1");
    return Reflect.construct(target, args, newTarget);
  },
});
mock.module("sharp", { exports: { default: traced } });
