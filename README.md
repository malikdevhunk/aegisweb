# AegisWeb — Zero-Trust Open Agentic Web Runtime & Conformance Studio

> **Open Agentic Web Challenge Entry** · Conforming 100% to Cognizant AI Lab's **Worldwide Agentic Web MVP Profile 0.3**
> Live Demo: **https://aegisweb-ew8.pages.dev** · MIT Open Source
> Designed, developed & built by [Saddam Malik](https://saddammalik.com)

## Why AegisWeb?
Most early "agentic websites" are either opaque server-side chatbots or unverified toy demos. **AegisWeb** delivers a complete, zero-trust browser-native Open Agentic Web experience **plus** a reusable open-source conformance harness for the entire OAW community:

1. **Zero-Dependency Standard ES Module Runtime (`/runtime/oaw-runtime.js`)** — Any website can `import { OAWRuntime } from 'https://aegisweb-ew8.pages.dev/runtime/oaw-runtime.js'` to parse, validate, and execute portable Neuro SAN JSON multi-agent graphs directly in the browser.
2. **Real Live Multi-Agent Workspace (Not a Passive Chatbot)** — `trip_orchestrator` coordinates `itinerary_planner`, `budget_auditor`, and an independent peer network (`peer-guard/risk_advisor`) to mutate the live webpage via **Registered Local Site Actions** (`set_budget_cap`, `attach_risk_advisory`, `add_itinerary_item`), with JSON Schema argument validation, **User-Owned Write Confirmation modals**, and cryptographic **SHA-256 Receipts**.
3. **Zero-Trust Security & Privacy Boundaries (OAW 0.3 Section 5)**:
   - **Origin Consent Dialogs** before contacting any peer network.
   - **Private Context (`sly_data`) Deny-by-Default Firewall** — proves `passport_number`, `corporate_card_last4`, and `max_secret_budget_usd` are stripped before calling peers.
   - **Pluggable Inference (Tenet 3)** — works out-of-the-box with a zero-key local deterministic router AND supports **BYOK** (OpenAI, OpenRouter, Groq, local Ollama) with strict **Key Isolation** (API keys never sent to peer origins).
   - **Fail-Closed Guards** — rejects malformed graphs, executable code injection, composition cycles, over-budget depth/invocations, and denied origins.
4. **Community Tool — Live 7-Check MVP Interoperability Lab & External Site Validator** — Run all 7 normative Section 6 checks in 1 click with real ms telemetry and downloadable JSON conformance reports, OR paste **any** external OAW 0.3 `agent-manifest.json` URL to audit CORS and Neuro SAN validity.

## Published OAW 0.3 Public Artifacts (CORS Enabled)
| Artifact | Public Path | Purpose |
| --- | --- | --- |
| Agent Site Manifest | `/agents/agent-manifest.json` & `/.well-known/agent-manifest.json` | Machine-readable index of networks, inference defaults & peer policies |
| Primary Network | `/agents/concierge.json` | 3-agent Neuro SAN JSON graph + site action schemas + peer links |
| Peer Network | `/agents/peer-guard.json` | Independent 2-agent risk & weather compliance peer network |
| Browser Runtime | `/runtime/oaw-runtime.js` | Standalone zero-dependency ES Module OAW 0.3 runtime |

## Verification & Automated Tests
```bash
node tests/verify-runtime.mjs
```
Runs schema validation on all published manifests/networks, executes the full multi-agent concierge workflow with site-action receipts, and verifies **7/7 Section 6 MVP Interoperability Checks**.

---
Designed, developed & built by [Saddam Malik](https://saddammalik.com).
