import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import tls from "node:tls";

// Makes any network attempt fail loudly, and takes every AI key out of the
// environment. Imported by the tests that run the real AI client on a fake SDK.

export const attempts: string[] = [];
const block = (name: string) => () => {
  attempts.push(name);
  throw new Error(`Network blocked in tests: ${name}`);
};
Object.assign(globalThis, { fetch: block("fetch") });
Object.assign(net.Socket.prototype, { connect: block("socket") });
for (const [m, k] of [[tls, "connect"], [http, "request"], [https, "request"], [dns, "lookup"]] as [object, string][]) {
  try {
    Object.assign(m, { [k]: block(k) });
  } catch {
    // read-only binding: the socket block above already covers it
  }
}
for (const k of Object.keys(process.env)) if (/ANTHROPIC|GROQ|OPENAI/.test(k)) delete process.env[k];
