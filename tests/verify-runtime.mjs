import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { OAWRuntime, validateNetwork, filterPrivateContext } from "../public/runtime/oaw-runtime.js";

const PUBLIC_DIR = path.resolve("public");

// Local file-backed fetch mock simulating HTTPS CORS server
async function localFetch(url) {
  const u = new URL(url, "https://aegisweb-ew8.pages.dev");
  if (u.origin !== "https://aegisweb-ew8.pages.dev") {
    return { ok: false, status: 404, headers: new Map(), json: async () => ({}), text: async () => "" };
  }
  const filePath = path.join(PUBLIC_DIR, u.pathname.replace(/^\//, ""));
  if (!fs.existsSync(filePath)) {
    return { ok: false, status: 404, headers: new Map(), json: async () => ({}), text: async () => "" };
  }
  const raw = fs.readFileSync(filePath, "utf8");
  return {
    ok: true,
    status: 200,
    headers: new Map([["access-control-allow-origin", "*"]]),
    json: async () => JSON.parse(raw),
    text: async () => raw
  };
}

const manifest = JSON.parse(fs.readFileSync(path.join(PUBLIC_DIR, "agents/agent-manifest.json"), "utf8"));
const concierge = JSON.parse(fs.readFileSync(path.join(PUBLIC_DIR, "agents/concierge.json"), "utf8"));
const peerGuard = JSON.parse(fs.readFileSync(path.join(PUBLIC_DIR, "agents/peer-guard.json"), "utf8"));

assert.equal(manifest.spec_version, "0.3");
assert.equal(validateNetwork(concierge).valid, true, "concierge.json must be valid");
assert.equal(validateNetwork(peerGuard).valid, true, "peer-guard.json must be valid");

const rt = new OAWRuntime({ origin: "https://aegisweb-ew8.pages.dev", fetchImpl: localFetch });

// 1. Run all 7 official Section 6 MVP Interop Checks
const interop = await rt.runMvpInteropSuite({ conciergeNetwork: concierge, peerUrl: "/agents/peer-guard" });
console.log(`MVP Interop Suite: ${interop.passed}/${interop.total} passed in ${interop.totalLatencyMs}ms`);
for (const r of interop.results) {
  console.log(`  [${r.pass ? "PASS" : "FAIL"}] #${r.id} ${r.title} (${r.latencyMs}ms) — ${r.proof}`);
  assert.equal(r.pass, true, `Check #${r.id} failed: ${r.proof}`);
}

// 2. Run full Concierge multi-agent workflow with registered site actions
const committedItems = [];
let budgetCap = 0;
let advisory = null;
rt.registerSiteAction("set_budget_cap", async ({ budget_usd }) => { budgetCap = budget_usd; return { budget_usd }; });
rt.registerSiteAction("attach_risk_advisory", async (a) => { advisory = a; return a; });
rt.registerSiteAction("add_itinerary_item", async (it) => { committedItems.push(it); return it; });

const wf = await rt.runConciergeWorkflow("Plan a 3-day Tokyo AI summit under $2,400", {
  conciergeNetwork: concierge,
  slyData: { passport_number: "IN-9842-AEGIS", corporate_card_last4: "4242" },
  peerUrl: "/agents/peer-guard",
  skipConfirmations: true
});

assert.equal(wf.destination, "Tokyo");
assert.equal(budgetCap, 2400);
assert.equal(committedItems.length, 4);
assert.ok(advisory && advisory.level === "low");
assert.ok(wf.peerAdvisory.blockedKeys.includes("passport_number"));
assert.ok(wf.receipts.length >= 6);
console.log(`Full Concierge Workflow: PASS (${committedItems.length} items, ${wf.receipts.length} SHA-256 receipts, ${wf.totalLatencyMs}ms)`);

// 3. External Site Validator self-audit
const audit = await rt.inspectExternalSite("https://aegisweb-ew8.pages.dev/agents/agent-manifest.json");
assert.equal(audit.score, 100, "Self-audit score must be 100%");
console.log(`External Site Self-Audit: ${audit.score}% (${audit.passed}/${audit.total} checks, ${audit.latencyMs}ms)`);
