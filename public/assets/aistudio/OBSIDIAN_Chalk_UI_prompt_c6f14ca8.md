You are an expert Principal Frontend & UI/UX Systems Architect specializing in React 18+, TypeScript, Tailwind CSS, and @xyflow/react (React Flow).

### Objective
Refactor the PentaFlow studio interface from a dense, cluttered split-screen into a progressive 5-step "Setup Wizard" that concludes with an interactive Flow Canvas as Step 5. You must apply the "Blueprint Obsidian" chalk/drafting visual design theme inspired by NotebookLM and architectural chalk drawings.

---

### Design System & Theme: "Blueprint Obsidian"
Implement the following custom color palette and aesthetic rules:

1. **Substrates & Surfaces:**
   - Void / Board: `#0D1117` (Deep matte chalkboard, zero glossy black)
   - Drafting Cards / Steps: `#161B22` with border `#30363D`
   - Floating Trays & Drawers: `#21262D`
   - Canvas Grid: Subtle radial-gradient dot rule using `rgba(241, 245, 249, 0.08)` on 20px intervals.

2. **Chalk Color Spectrum (5-Layer Stratum):**
   - L0 (Perimeter/DMZ): Dust Lilac (`#C4B5FD`)
   - L1 (Sources/Ingress): Powder Cyan (`#93C5FD`)
   - L2 (Operations/AI): Mineral Amber (`#FDE047`)
   - L3 (Sinks/Datastores): Sage Calcite (`#86EFAC`)
   - L4 (Infrastructure): Atmosphere Sky (`#7DD3FC`)

3. **Accents & Polish:**
   - Active Accent / Primary CTA: Terracotta Chalk (`#FB923C`)
   - Node Selection Halo: Warm Sand (`#FDE68A`) with soft diffuse glow (`box-shadow: 0 0 12px -2px rgba(...)`)
   - Text: Bone White (`#F1F5F9`) for primary labels; Chalk Dust (`#94A3B8`) for monospace telemetry.

---

### Functional Architecture: 5-Step Stepper

1. **Step 1: System Scope & Ingress Perimeter**
   - Inputs: System Name, Environment Tier (Production, Staging, Sandbox), and Ingress Perimeter (e.g., Envoy WAF, mTLS API Gateway).
2. **Step 2: Data Sources, Pipelines & AI Logic**
   - Inputs: Layer 1 Sources register (protocols, classification tags) and Layer 2 Processing/AI modules (JSON Schema, PII Tokenizer, AI model).
3. **Step 3: Storage, Sinks & Substrate**
   - Inputs