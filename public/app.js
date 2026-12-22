import { OAWRuntime, PluggableInferenceRouter } from "/runtime/oaw-runtime.js";

const state = {
  conciergeNetwork: null,
  budgetCap: 2400,
  items: [],
  advisory: null,
  lastInteropReport: null,
  slyData: {
    passport_number: "IN-9842-AEGIS",
    corporate_card_last4: "4242",
    max_secret_budget_usd: 9500
  }
};

// Modal helper for User-Owned Write Confirmation & Third-Party Origin Consent
const modalBackdrop = document.getElementById("modal-backdrop");
const modalEyebrow = document.getElementById("modal-eyebrow");
const modalTitle = document.getElementById("modal-title");
const modalDesc = document.getElementById("modal-desc");
const modalPayload = document.getElementById("modal-payload");
const modalApprove = document.getElementById("modal-approve");
const modalDeny = document.getElementById("modal-deny");

function askModal({ eyebrow, title, desc, payload, approveLabel = "Approve & Commit", denyLabel = "Deny (Fail Closed)" }) {
  return new Promise((resolve) => {
    modalEyebrow.textContent = eyebrow;
    modalTitle.textContent = title;
    modalDesc.textContent = desc;
    modalPayload.textContent = JSON.stringify(payload, null, 2);
    modalApprove.textContent = approveLabel;
    modalDeny.textContent = denyLabel;
    modalBackdrop.classList.remove("hidden");

    const cleanup = (approved) => {
      modalBackdrop.classList.add("hidden");
      modalApprove.onclick = null;
      modalDeny.onclick = null;
      resolve({ approved });
    };
    modalApprove.onclick = () => cleanup(true);
    modalDeny.onclick = () => cleanup(false);
  });
}

const router = new PluggableInferenceRouter({ mode: "local-deterministic", provider: "local", model: "aegis-planner-local" });

const runtime = new OAWRuntime({
  origin: window.location.origin,
  router,
  onConsentRequest: async (req) => askModal({
    eyebrow: "ZERO-TRUST PEER ORIGIN CONSENT (OAW 0.3 SECTION 3.2)",
    title: `Allow loading peer network from ${req.peerOrigin}?`,
    desc: "Peer agents will execute locally in your browser under your active router. Your BYOK key is NEVER sent to the peer, and private sly_data is deny-by-default.",
    payload: req,
    approveLabel: "Grant Origin Consent",
    denyLabel: "Block Peer Origin"
  }),
  onActionConfirmation: async (req) => askModal({
    eyebrow: "USER-OWNED SITE ACTION CONFIRMATION (OAW 0.3 SECTION 5)",
    title: `Commit site action '${req.action}'?`,
    desc: `${req.purpose} (Effect: ${req.effect} · Origin: ${req.origin})`,
    payload: { requestId: req.requestId, action: req.action, arguments: req.args },
    approveLabel: "Approve & Sign Receipt",
    denyLabel: "Decline Action"
  })
});

// Register real local site action handlers that mutate the live DOM & workspace state
runtime.registerSiteAction("set_budget_cap", async ({ budget_usd }) => {
  state.budgetCap = budget_usd;
  renderWorkspace();
  return { budget_usd };
});

runtime.registerSiteAction("attach_risk_advisory", async ({ level, summary }) => {
  state.advisory = { level, summary };
  renderWorkspace();
  return { level, summary };
});

runtime.registerSiteAction("add_itinerary_item", async (item) => {
  const entry = { ...item, id: `item_${Date.now()}_${Math.random().toString(36).slice(2,5)}` };
  state.items.push(entry);
  renderWorkspace();
  return entry;
});

function renderWorkspace() {
  const used = state.items.reduce((s, it) => s + Number(it.cost_usd || 0), 0);
  document.getElementById("budget-cap-val").textContent = `$${state.budgetCap.toLocaleString()}`;
  document.getElementById("budget-used-val").textContent = `$${used.toLocaleString()}`;
  const pct = Math.min(100, Math.round((used / Math.max(1, state.budgetCap)) * 100));
  const fill = document.getElementById("budget-progress");
  fill.style.width = `${pct}%`;
  fill.style.background = used > state.budgetCap ? "var(--crimson)" : "var(--primary)";

  const pill = document.getElementById("budget-status-pill");
  if (state.items.length === 0) {
    pill.className = "badge-neutral";
    pill.textContent = "Awaiting Plan";
  } else if (used <= state.budgetCap) {
    pill.className = "badge-emerald";
    pill.textContent = `Within Budget ($${(state.budgetCap - used).toLocaleString()} buffer)`;
  } else {
    pill.className = "badge-crimson";
    pill.textContent = `Over Budget by $${(used - state.budgetCap).toLocaleString()}`;
  }

  document.getElementById("metric-receipts").textContent = String(runtime.receipts.length);

  const listEl = document.getElementById("itinerary-list");
  if (state.items.length === 0) {
    listEl.innerHTML = `<div class="empty-state">Click <strong>Run Agent Network</strong> above to invoke <code>trip_orchestrator</code> and commit schema-verified cards here.</div>`;
  } else {
    listEl.innerHTML = state.items.map((it, idx) => {
      const receipt = runtime.receipts.find((r) => r.action === "add_itinerary_item" && r.args?.title === it.title);
      return `<div class="itinerary-card">
        <div>
          <div class="it-day">Day ${it.day} · ${it.category}</div>
          <div class="it-title">${escapeHtml(it.title)}</div>
          <div class="it-notes">${escapeHtml(it.notes || "")}</div>
        </div>
        <div class="it-right">
          <div class="it-cost">$${Number(it.cost_usd).toLocaleString()}</div>
          ${receipt ? `<div class="it-receipt">SHA256 #${receipt.hash}</div>` : ""}
        </div>
      </div>`;
    }).join("");
  }
}

function renderAdvisory(peerAdvisory) {
  const box = document.getElementById("risk-advisory-box");
  if (!peerAdvisory) { box.classList.add("hidden"); return; }
  box.className = `advisory-box ${peerAdvisory.level || "low"}`;
  document.getElementById("advisory-level").textContent = `${(peerAdvisory.level || "low").toUpperCase()} RISK`;
  document.getElementById("advisory-origin").textContent = peerAdvisory.peerOrigin || window.location.origin;
  document.getElementById("advisory-text").textContent = peerAdvisory.summary;
  const fw = document.getElementById("advisory-firewall");
  const allowTags = (peerAdvisory.forwardedKeys || []).map((k) => `<span class="tag-allow">Forwarded: ${k}</span>`).join("");
  const blockTags = (peerAdvisory.blockedKeys || []).map((k) => `<span class="tag-block">Blocked sly_data: ${k}</span>`).join("");
  fw.innerHTML = allowTags + blockTags;
}

function renderTraces(traces) {
  const el = document.getElementById("trace-list");
  el.innerHTML = traces.map((t) => {
    const { id, ts, type, ...rest } = t;
    return `<div class="trace-item">
      <div class="trace-top">
        <span class="trace-type">${type}</span>
        <span class="mono-small">${ts.split("T")[1].slice(0, 12)}</span>
      </div>
      <div class="trace-detail">${escapeHtml(JSON.stringify(rest))}</div>
    </div>`;
  }).join("");
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}

// Highlight graph nodes briefly
function pulseNodes() {
  const nodes = document.querySelectorAll(".g-node");
  nodes.forEach((n) => n.classList.add("active"));
  setTimeout(() => nodes.forEach((n) => n.classList.remove("active")), 1800);
}

// Tabs
document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((b) => { b.classList.remove("active"); b.setAttribute("aria-selected", "false"); });
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    btn.setAttribute("aria-selected", "true");
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add("active");
  });
});

// Prompt chips
document.querySelectorAll(".chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    document.getElementById("prompt-input").value = chip.dataset.prompt;
  });
});

// Run Agent Network
document.getElementById("run-btn").addEventListener("click", async () => {
  const btn = document.getElementById("run-btn");
  const prompt = document.getElementById("prompt-input").value.trim();
  if (!prompt || !state.conciergeNetwork) return;

  btn.disabled = true;
  btn.textContent = "Executing Agents...";
  state.items = [];
  renderWorkspace();
  pulseNodes();

  try {
    const requireConfirm = document.getElementById("toggle-confirm").checked;
    const forceConsent = document.getElementById("toggle-consent").checked;

    const result = await runtime.runConciergeWorkflow(prompt, {
      conciergeNetwork: state.conciergeNetwork,
      slyData: state.slyData,
      peerUrl: "/agents/peer-guard",
      forcePeerConsent: forceConsent,
      skipConfirmations: !requireConfirm
    });

    document.getElementById("metric-latency").textContent = `${result.totalLatencyMs} ms`;
    renderAdvisory(result.peerAdvisory);
    renderTraces(result.traces);

    const sumBox = document.getElementById("llm-summary-box");
    sumBox.textContent = result.llmSummary;
    sumBox.classList.remove("hidden");
  } catch (err) {
    renderTraces([...runtime.traces, { id: "err", ts: new Date().toISOString(), type: "runtime_fail_closed", error: String(err) }]);
  } finally {
    btn.disabled = false;
    btn.textContent = "Run Agent Network";
  }
});

// Export & Reset
document.getElementById("clear-plan-btn").addEventListener("click", () => {
  state.items = [];
  state.advisory = null;
  document.getElementById("risk-advisory-box").classList.add("hidden");
  renderWorkspace();
});

document.getElementById("export-plan-btn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify({ budgetCap: state.budgetCap, items: state.items, advisory: state.advisory, receipts: runtime.receipts }, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "aegisweb-plan-receipts.json";
  a.click();
});

// Interop Suite
document.getElementById("run-interop-btn").addEventListener("click", async () => {
  const btn = document.getElementById("run-interop-btn");
  btn.disabled = true;
  btn.textContent = "Running 7 Checks...";
  try {
    const report = await runtime.runMvpInteropSuite({ conciergeNetwork: state.conciergeNetwork, peerUrl: "/agents/peer-guard" });
    state.lastInteropReport = report;
    document.getElementById("download-report-btn").disabled = false;
    document.getElementById("interop-badge").textContent = `${report.passed}/${report.total} PASS`;

    const sumEl = document.getElementById("interop-summary");
    sumEl.classList.remove("hidden");
    sumEl.innerHTML = `<span>OAW MVP Profile 0.3 Conformance: <strong>${report.passed}/${report.total} Checks Passed</strong></span><span class="mono-small">Total elapsed: ${report.totalLatencyMs} ms</span>`;

    document.getElementById("interop-results").innerHTML = report.results.map((r) => `
      <div class="check-card ${r.pass ? "pass" : "fail"}">
        <div class="check-head">
          <span class="check-title">#${r.id} · ${escapeHtml(r.title)}</span>
          <span class="${r.pass ? "badge-emerald" : "badge-crimson"}">${r.pass ? "PASS" : "FAIL"} · ${r.latencyMs}ms</span>
        </div>
        <div class="check-meta">Spec Reference: ${r.specRef}</div>
        <div class="check-proof">${escapeHtml(r.proof)}</div>
      </div>
    `).join("");
  } finally {
    btn.disabled = false;
    btn.textContent = "Run All 7 MVP Checks";
  }
});

document.getElementById("download-report-btn").addEventListener("click", () => {
  if (!state.lastInteropReport) return;
  const blob = new Blob([JSON.stringify(state.lastInteropReport, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "aegisweb-oaw-0.3-conformance-report.json";
  a.click();
});

// External Site Validator
document.getElementById("inspect-url-btn").addEventListener("click", async () => {
  const input = document.getElementById("external-url-input");
  const url = input.value.trim() || `${window.location.origin}/agents/agent-manifest.json`;
  input.value = url;
  const out = document.getElementById("external-results");
  out.innerHTML = `<div class="empty-state-sm">Fetching &amp; validating ${escapeHtml(url)}...</div>`;
  const res = await runtime.inspectExternalSite(url);
  out.innerHTML = `
    <div class="interop-summary" style="margin-bottom:10px;">
      <span>Conformance Score: <strong>${res.score}%</strong> (${res.passed || 0}/${res.total || res.checks.length} checks)</span>
      <span class="mono-small">${res.latencyMs} ms</span>
    </div>
    <div class="interop-grid">
      ${res.checks.map((c) => `
        <div class="check-card ${c.pass ? "pass" : "fail"}">
          <div class="check-head">
            <span class="check-title">${escapeHtml(c.name)}</span>
            <span class="${c.pass ? "badge-emerald" : "badge-crimson"}">${c.pass ? "PASS" : "FAIL"}</span>
          </div>
          <div class="check-proof">${escapeHtml(c.detail)}</div>
        </div>
      `).join("")}
    </div>
  `;
});

// BYOK Settings
document.getElementById("save-byok-btn").addEventListener("click", () => {
  const mode = document.getElementById("byok-mode").value;
  const provider = document.getElementById("byok-provider").value;
  const model = document.getElementById("byok-model").value.trim() || "aegis-planner-local";
  const apiKey = document.getElementById("byok-key").value.trim();
  router.configure({ mode, provider, model, apiKey });
  document.getElementById("router-pill").textContent = mode === "byok" ? `Router: BYOK (${provider})` : "Router: Local Deterministic";
  document.getElementById("byok-saved-msg").textContent = `Active: ${mode} / ${provider} / ${model}`;
});

// Artifact Viewer
async function loadArtifact(path) {
  const viewer = document.getElementById("artifact-viewer");
  const link = document.getElementById("artifact-direct-link");
  link.href = path;
  link.textContent = `${path} ↗`;
  viewer.textContent = "Loading...";
  const resp = await fetch(path);
  viewer.textContent = await resp.text();
}

document.querySelectorAll(".artifact-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".artifact-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    loadArtifact(btn.dataset.artifact);
  });
});

// Boot
async function init() {
  const resp = await fetch("/agents/concierge.json");
  state.conciergeNetwork = await resp.json();
  document.getElementById("external-url-input").value = `${window.location.origin}/agents/agent-manifest.json`;
  renderWorkspace();
  loadArtifact("/agents/agent-manifest.json");
}
init();
