Refactor the PentaFlow studio UI/UX from the current dense split-pane layout into a progressive 5-step "Setup Wizard" workflow that culminates in the interactive Flow Canvas & Governance Studio as the final deliverable.

### 1. Problem Statement
The current interface is cluttered because the left specification pane simultaneously renders 10-dimension accordion forms, 5-layer taxonomy controls, AI context injectors, and enterprise architecture blueprints alongside a live @xyflow/react canvas. Users experience high cognitive load before seeing any architecture diagram.

### 2. Core UX Objective
Replace the upfront split-pane with a guided, distraction-free Setup Wizard ("Linear Input, Non-Linear Exploration"):
- Steps 1 to 4 collect and validate data incrementally per page (1 intent per step).
- Step 5 compiles the canonical AST and transitions into the full-screen interactive Flow Workspace with multi-perspective lenses, layout controls, self-healing, and export tools.
- Users can switch back to "Edit Wizard" or toggle the "Split Canvas" at any time without losing pinned coordinates or AST state.

---

### 3. Wizard Step-by-Step Architecture

#### Stepper Navigation (Top Header Bar)
- Visual breadcrumbs: `[1. System Scope] ➔ [2. Data & AI Pipelines] ➔ [3. Trust & Security] ➔ [4. Governance & RoPA] ➔ [5. Interactive Flows]`
- Header utilities: Archetype Preset selector ("Load FinTech", "Load Healthcare"), AI Narrative Assistant toggle, and "Skip to Flow (Compile Default)".
- Sticky Bottom Action Bar across steps: `[Back]`, `[Save Draft to IndexedDB]`, `Step indicator (e.g., "Step 2 of 5")`, `[Next: Step Name ➔]`.

---

#### Step 1: System Scope & Flow Archetype (Page 1)
- **Goal:** Define system identity, processing classification, and entry perimeter.
- **Form Inputs:**
  - System Name, Environment (`Production`, `Staging`, `Sandbox`), and Target Cloud/On-Prem Region.
  - Ingress Perimeter (DMZ, API Gateway, Edge CDN, TLS/mTLS termination).
  - Business Process Classification & System Criticality rating.
  - *Quick Action:* "Select Pre-built Archetype" to prepopulate remaining steps.

#### Step 2: Data Sources, Pipeline & AI Logic (Page 2)
- **Goal:** Define Ingress Sources (L1) and Operations / Processing logic (L2).
- **Form Inputs:**
  - **Sources Register (L1):** Source identity, ingress protocol (Kafka, REST, gRPC, CDC, DICOM), payload classification (PII, Financial, Sensitive, Telemetry).
  - **Processing & AI Logic (L2):** Schema validation format (JSON Schema, Avro, Protobuf), PII masking/tokenization gates, and AI/ML inference or dbt ELT steps.
  - *AI Assistant:* "Rephrase / Expand" input to auto-extract sources and operations from unstructured architecture notes.

#### Step 3: Storage, Sinks & Trust Zones (Page 3)
- **Goal:** Define downstream storage repositories (L3) and infrastructure/compute substrates (L4).
- **Form Inputs:**
  - **Data Sinks (L3):** Target datastores (S3, PostgreSQL, Iceberg Lakehouse, RoPA Ledger), data retention policy, and encryption at rest (`AES-256-GCM`, `FIPS-140-3`, None).
  - **Infrastructure Substrate (L4):** Kubernetes cluster, Zero-Trust Service Mesh, KMS HSM root.
  - **Network Boundaries:** Enclave assignments (`App Mesh`, `Restricted Vault`, `DMZ`).

#### Step 4: Governance, Statutory Mandates & Cross-Border (Page 4)
- **Goal:** Configure compliance frameworks before graph compilation.
- **Form Inputs:**
  - **DPDPA 2023 / Privacy Posture:** Lawful basis (Section 6 Consent vs. Section 7 Legitimate), Child/Sensitive Data gate (Sec 9), and Cross-border sovereign whitelist status (Sec 16).
  - **Third-Party Processors (TPRM):** Vendor name, country, and signed DPA status (Sec 8(2)).
  - **Security Baseline:** Target NIST SP 800-53 controls (`SC-8`, `SC-28`, `SI-10`, `PT-2`) and DAMA Data Quality targets.

#### Step 5: The End Result — Generated Interactive Flows & Studio (Page 5 / Canvas View)
- Trigger: Clicking `[Compile & Launch Flow Canvas 🚀]` compiles the inputs into canonical `PentaNodeData` and `PentaEdgeData` AST instances and launches the canvas.
- **Layout & Features:**
  - **Full-Screen Canvas Viewport:** Clean dark slate void (`#020617`) with minimal chrome.
  - **Top Floating Lens Switcher:** Toggle between `Logical Data Flow`, `IT Architecture Flow`, and `Regulatory Impact Flow`.
  - **View Controls:** Standard 2D topological layout (`LR` / `TB`), Isometric 5-Layer Stack, and 3D WebGL Layer Simulator.
  - **Quick Governance Bar:** 1-Click Self-Healing ("Insert Schema Validator", "Add PII Masking Shield", "Enforce mTLS 1.3") with interactive Undo/Redo stack.
  - **Navigation Utility:** A `[⚙ Modify Inputs]` button in the top bar allows stepping back into any wizard step or opening a compact slide-over inspector without destroying user-pinned node coordinates.

---

### 4. Visual Design Tokens & Ergonomics
- **Aesthetic:** Dark-mode atmospheric minimalism (`bg-slate-950` canvas, `bg-slate-900/90` wizard cards, `border-slate-800` borders, `indigo-600` primary accents).
- **Typography:** Tabular monospace (`font-mono tabular-nums`) for technical metrics, protocols, and control IDs; clean sans-serif for wizard step instructions.
- **Card Layout:** Max-width wizard container (`max-w-4xl mx-auto py-8`) with focused 2-column input grids per step to prevent vertical scrolling fatigue.
- **State Persistence:** Asynchronously persist form state to `IndexedDB` so refreshing or navigating steps preserves all draft inputs.