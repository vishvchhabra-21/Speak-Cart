# SpeakCart — Development Curve & Interview Q&A

A chronological walkthrough of how **SpeakCart** (an AI voice shopping assistant for a 793-product Indian store) was designed, built, debugged, and refined. Written as an interviewer Q&A so you can explain every architectural decision, the alternatives considered, and why each choice was made.

---

## Phase 1: Architecture, Hosting & Stack

### Q1. Why did you choose Next.js App Router + TypeScript with no database and minimal libraries?
- **Options considered:**
  1. Separate React/Vite frontend + FastAPI/Express backend + PostgreSQL/MongoDB.
  2. Next.js App Router + TypeScript in one repo, in-memory JSON catalog, only the `openai` SDK.
  3. Next.js + Tailwind CSS + component/animation libraries (shadcn/ui, Framer Motion).
- **What we chose & why:**
  - **Next.js 16 (App Router) + TypeScript** keeps the storefront, API route (`/api/chat`), and static product images in one repo with zero-config deployment to Vercel. Serverless routes keep API keys off the client.
  - **No database:** All 793 products fit into a 233 KB JSON file (`data/catalog.json`). Loading it into memory is instant, free, and eliminates DB hosting, latency, and connection pooling.
  - **No extra UI/animation libraries:** Plain CSS Modules + `next/font` keep the bundle tiny, avoid dependency churn, and give full control over mobile layout, glassmorphism fallbacks, and reduced-motion rules.

### Q2. Why Vercel over other free hosting platforms?
- **Options considered:** Vercel (Hobby), Netlify, Cloudflare Pages, Render, Hugging Face Spaces.
- **What we chose & why:** **Vercel** has first-class Next.js App Router support, fast cold starts for Node.js serverless functions (`maxDuration: 60s`), and clean environment variable management. Netlify works but is slightly less seamless for Next.js; Cloudflare Pages has Edge runtime constraints; Render and Hugging Face Spaces have slower cold starts and fit Python backends better.

---

## Phase 2: Product Catalog & Images

### Q3. The source `products.json` was 8.6 MB with base64 images. How did you handle that?
- **Options considered:**
  1. Serve `products.json` directly or pass base64 images through `/api/chat`.
  2. Strip images completely and use drawn category icons only.
  3. Build-time script that splits `catalog/products.json` into a lean `data/catalog.json` (233 KB) + static `public/products/<id>.jpg` files (240px, ~6 MB total).
- **What we chose & why:**
  - Initially we used drawn category icons only, then upgraded to **Option 3** when real product photos were requested.
  - `npm run build:catalog` cleans and deduplicates rows, drops images from the JSON, and writes each base64 JPEG to `public/products/<id>.jpg`.
  - Because the frontend already knows each product's `id`, it loads `/products/<id>.jpg` directly. Neither the LLM nor `/api/chat` ever touches image bytes, keeping tokens and latency low.
  - **Why plain `<img>` instead of `next/image`:** The JPEGs are already pre-sized to 240px, and Vercel's free tier has a monthly image-optimization quota. We serve them with a 7-day `Cache-Control` header in `next.config.ts`, with the drawn category tile (`Art`) as a fallback if any image fails.

### Q4. Why send all 793 slim products to the browser in `app/page.tsx`?
- **Options considered:**
  1. Paginated `/api/products` backend endpoint.
  2. Send a slim list (`id`, `name`, `type`, `price_inr`, `store`, `category` — no descriptions/keywords) from the Server Component to the client (~187 KB raw, ~35 KB gzipped).
- **What we chose & why:** Once the app shifted to a **normal shop with an AI bubble**, shoppers needed instant client-side search, department tabs, category chips, and sorting with zero network lag and no extra API route.

---

## Phase 3: Search Engine (`lib/search.ts`)

### Q5. Why keyword scoring instead of vector embeddings / RAG?
- **Options considered:**
  1. Vector embeddings + similarity search (e.g. OpenAI/NVIDIA embeddings + vector store).
  2. Custom weighted keyword search with tokenization, synonyms, and filters.
- **What we chose & why:** **Weighted keyword search** is free, sub-millisecond, deterministic, and uses zero external API quota — ideal for 793 structured products.
  - Weights: `type` (4), `name`/`keywords` (3), `category` (2), `store` (1.5), `description` (1), plus phrase bonuses and partial matches.
  - Normalizes Indian/casual terms (`chappal` → footwear, `t-shirt`/`tshirt`/`tee`, `atta`, `specs`, `kurti`, simple plurals) and strips filler words (`under`, `rupees`, `want`).
  - Trade-off: Very vague queries ("daily essentials") rank weaker than semantic search. Embeddings remain a clean future upgrade.

### Q6. What real bugs did you hit in search, and how did you fix them?
- **Bug 1 — Wrong category guesses:** Asking for a `"steel water bottle under Rs 600"` caused the LLM to pass `category: "Travel Essentials"`, hiding the real bottles in `"Kitchen and Dining"` and replying that none existed.
  - **Fix:** If the best match inside the requested category scores under **60%** of the best match across the whole catalog, drop the category filter.
- **Bug 2 — Loose matches ruining "cheapest first":** Sorting by price low-to-high put a Rs 33 hand sanitizer and baby bottles above real steel water bottles just because they contained the word `"bottle"`.
  - **Fix:** Drop any result scoring under **50%** of the top relevance score *before* applying price sorting.

---

## Phase 4: AI Provider, Models & Latency (`lib/llm.ts`, `lib/agent.ts`)

### Q7. How did you choose between NVIDIA NIM and Groq, and why keep both?
- **Options considered:**
  1. NVIDIA NIM only (`nemotron-3-ultra-550b` + `nemotron-3.5-lightning-30b` fallback).
  2. Groq only (`gpt-oss-120b` + `gpt-oss-20b` fallback).
  3. **Groq first, NVIDIA as automatic backup**, both via the OpenAI-compatible SDK.
- **What we chose & why:**
  - In early tests *without* server guardrails, NVIDIA Nemotron (reasoning on) was accurate (0 fake cart claims) but slow (**3–15s** per turn), whereas Groq `gpt-oss-120b` was fast (**0.5–2s**) but occasionally claimed "added to cart" without calling the tool or quoted a wrong price.
  - Instead of accepting slowness, we built **server-side guardrails** (`lib/guards.ts`) so Groq achieved the same 0-error accuracy at **0.5–2s**.
  - Keeping NVIDIA as automatic fallback protects against Groq's free-tier **8,000 tokens/minute** limit and burst `429` throttling. On a `429`, we rotate to the next model/provider; if all are throttled, we wait 3s and retry once. Each call has a 20s timeout with no SDK retries so fallback triggers fast.

### Q8. Should hidden reasoning (`enable_thinking` / `reasoning_effort`) be on or off?
- **Options considered:** Reasoning off (faster) vs. reasoning on (more accurate).
- **What we chose & why:**
  - **Main model: ON** (`NVIDIA_THINKING=on`, `GROQ_REASONING=medium`). With reasoning off, Nemotron was ~3× faster but invented product details, ignored `"add two"`, and once looped `"मैं नेमोट्रॉन हूँ"` for ~2,000 words in Hindi.
  - **Memory extractor: OFF / LOW.** With thinking on, the small model spent its token budget thinking and returned empty JSON.

### Q9. How did you cut turn latency from 10–30s down to 0.5–2s?
- **Problem:** Originally, showing product cards and saving memory were separate tool calls, adding 1–2 extra LLM round trips (~4s each) on every turn.
- **Options considered:**
  1. Keep separate tools (`show_products`, `save_memory`).
  2. Append a hidden structured `<meta>{...}</meta>` tag to the end of the assistant's reply, stripped by the server.
- **What we chose & why:** **The `<meta>` tag** (`show`, `sections`, `remember`). A turn with no search now takes a single LLM call instead of 2–3. Malformed `<meta>` is safely ignored, and product IDs in `show` are only accepted if they were returned by a tool this turn, are on screen, or are in the cart.

### Q10. Why did you add `search_sections` for trip/pet/event requests?
- **Problem:** When asked to pack for a `"5 day Goa trip"` or shop for a `"puppy"`, the AI returned only 1 top and 1 bottom per person, or 1 dog toy. Doing 4–5 separate `search_products` calls blew Groq's 8k TPM limit and pushed turns to 13–40s.
- **What we chose & why:** Added a single batched tool **`search_sections`** (2–5 sections, up to 3 products each in one call), paired with server-side section filling (`fillSections`) that tops up thin sections from the turn's search log so a Goa trip reliably returns 4 sections × 3 products (e.g. Beachwear, Casual outfits, Footwear, Sun care) without extra LLM round trips.

---

## Phase 5: Guardrails, Prompting & Memory (`lib/guards.ts`, `lib/memory.ts`, `lib/prompt.ts`)

### Q11. Why did you change from "ask 5–7 questions first" to "show first, ask later"?
- **Options considered:**
  1. Ask 5–7 clarifying questions (size, colour, style, budget) before showing any products.
  2. Show a curated spread of real options immediately for any named need, plus at most one short follow-up question.
- **What we chose & why:** User testing showed asking size/style questions upfront felt slow and unintelligent. Now the AI only asks without showing when there is genuinely nothing to search (`"I want to buy something"`). For `"more options"`, `skip_shown: true` prevents repeating items already on screen.

### Q12. What server-side guardrails prevent hallucinations and bad cart actions?
Fast models still slip occasionally, so **`lib/guards.ts`** verifies every reply before it reaches the shopper:
1. **Cart intent lock:** `add_to_cart` / `set_cart_quantity` / `clear_cart` only execute if the user's message actually asks for a cart change (`"add"`, `"buy"`, `"yes"`, `"first one"`, `"डाल दो"`). Browsing phrases like `"show me more options"` are explicitly excluded (fixed a bug where `"more"` triggered an add).
2. **Fake cart claim check:** If the reply says `"added"` or `"removed"` when the cart didn't change, the server triggers one `"System check"` rewrite.
3. **Price verification:** Every `Rs N` in the reply must match a real product price seen this turn (or 1–5× qty, a pair sum, cart total, or a user-stated budget), compared in whole rupees so decimal prices like `Rs 224.1` work whether spoken as `Rs 224` or `Rs 224.1`.
4. **Card-to-text alignment:** Cards are matched to products actually mentioned by name + price, so the UI never displays cards the AI didn't discuss (and vice versa).
5. **One question & runaway cap:** Keeps only the first question, strips `<think>` tags/markdown/raw IDs, removes repeated sentences, and caps replies at 4 sentences / 600 chars so TTS never rambles.

### Q13. How does memory work if the serverless backend is stateless?
- **Options considered:**
  1. Store sessions in Redis / a database.
  2. Keep state in browser `localStorage` (`speakcart:v1`) and send it on each request, validated server-side.
- **What we chose & why:** **Client-held stateless memory** (zero DB cost, serverless-friendly). Every request sends:
  - Last 20 chat messages (sanitized: fake `"system"` roles dropped against prompt injection, same-role turns merged).
  - Structured `requirements` (max 20 facts like `budget`, `recipient`, `gender`) extracted in parallel by the fast model (`gpt-oss-20b`) — because the main model often ignored `remember`.
  - Junk/grounding filters drop placeholders (`"unknown"`, `"not specified"`), `cart_*` keys, pronouns, and any English fact not grounded in what the shopper actually said.
  - `onScreen` product IDs so `"add the second one"` resolves accurately.
  - Cart items are stored only as `{ id, quantity }`; the server always looks up real names and prices from the catalog so the browser can never spoof prices.

---

## Phase 6: Frontend & UX Evolution (`app/ui/`)

### Q14. How did the UI evolve from the first build to the final version?
1. **Voice-first home → Shop-first with AI bubble:** Initially the home screen was a voice assistant with quick chips. At the owner's request, it became a familiar mobile storefront (search, 7 photo department tabs, category chips, sort, 2-column grid, "Show more") with the purple-pink **"Ask SpeakCart AI"** bubble docked in its own bottom bar so it never covers products.
2. **Stale cards bug:** Asking `"suggest me more products"` after adding to cart left old product cards on screen. Fixed by replacing cards whenever new products arrive, keeping old cards *only* after a cart change that brings no new items, and clearing them otherwise.
3. **Visual polish & seller cleanup:** Upgraded to Sora display + Manrope body typography, removed seller badges (`Amazon.in`, `Blinkit`, etc.) from cards and cart while keeping store names searchable, added smooth scrolling + CSS `animation-timeline: view()` card reveals (guarded by `@supports` and `prefers-reduced-motion`), a back-to-top button, and horizontal AI recommendation carousels (`product-row.tsx`) with swipe + prev/next arrows on overflow.
4. **Light/Dark mode toggle (`theme.ts`):** Added a header sun/moon button that respects `prefers-color-scheme` on first visit and persists manual choices in `speakcart:theme`. An inline `<head>` script applies `data-theme` before first paint to prevent a white flash on reload.
   - **Subtle dark-mode bug caught in visual testing:** Product photos use `mix-blend-mode: multiply` to blend white backgrounds into card panels. In dark mode, multiplying onto a dark tile made dark products (like the backpack in the `"More"` tab) vanish. Fix: dedicated `--photo` token that stays light (`#e4e3eb`) in dark mode.

---

## Phase 7: Voice & Mobile Reality (`app/ui/mic.ts`, `app/ui/speech.ts`)

### Q15. Why Web Speech API, and what real-world issues did you hit?
- **Options considered:**
  1. Paid cloud STT + TTS (Whisper / Deepgram / ElevenLabs).
  2. Browser-native Web Speech API (`SpeechRecognition` + `speechSynthesis`) — free, zero server audio bandwidth.
- **What we chose & why:** Started with **Web Speech API** to keep the app free and dependency-light, then iteratively solved UX pain points:
  - **Cut off mid-sentence:** Browser recognition stopped after ~1s of pause. Fixed with `continuous: true` and our own **2.5s silence timer** (`SILENCE_MS = 2500`).
  - **Hands-free voice mode by default:** Opening the AI starts listening immediately and reopens the mic after each reply is spoken. Added a **Mute mic** button, a **3-quiet-rounds auto-pause** (so the mic isn't stuck on forever), and an explicit keyboard button to exit voice mode.
  - **Spoken price formatting:** Converts `Rs 1,244` → `"1,244 rupees"` / `"1,244 रुपये"` so TTS reads prices naturally.
- **Mobile limitations discovered during real-phone testing:**
  1. **HTTPS required:** Opening the app via LAN HTTP (`http://172.20.10.2:3010`) blocked `SpeechRecognition` on both iPhone and Android. Resolved for testing with a temporary Cloudflare Quick Tunnel (`https://...trycloudflare.com`); production Vercel deployment provides HTTPS automatically.
  2. **Chrome on iOS:** Apple restricts WebKit speech recognition in third-party iOS browsers; Safari works better, and a server-side STT fallback (e.g. Whisper) is the real long-term fix.
  3. **Speaking speed (`1.3×`):** Setting `u.rate = 1.3` in `speech.ts` works in the API, but mobile OS TTS engines do not consistently honour playback rate changes. A server-side TTS endpoint returning audio with fixed playback speed would guarantee consistent `1.3×` across devices.

---

## Phase 8: Testing, Security & Trade-offs

### Q16. How did you test and harden the app?
- **Unit tests (`npm test`):** 56 tests using Node's built-in test runner (no Jest/Vitest needed), covering search scoring, category/loose-match guards, cart math, memory sanitization/grounding, rate limiting, tool execution, and reply guardrails.
- **Live AI scripts (`scripts/`):** `try-chat.mjs` and `try-catalog.ts` run real multi-turn English & Hindi conversations (gift flow, Goa trip, puppy, direct add) and automatically count fake cart claims, wrong prices, and errors.
- **Security & reliability:**
  - Server-side price lookup (client cannot tamper with cart prices).
  - Input limits: 500-char message cap, 64 KB body cap, role sanitization against prompt injection.
  - Per-IP rate limiter (`lib/rate-limit.ts`): 12 req/min, 200 req/day, returning `429` + `Retry-After` (in-memory for demo; upgrade path is Upstash Redis).
  - Browser accessibility: `aria-live` regions, `inert` on closed drawers, keyboard focus management, `prefers-reduced-motion` support, 44px touch targets.

### Q17. If you had one more sprint, what would you improve first?
1. **Deploy to Vercel** so phones always have a permanent HTTPS URL.
2. **Server-side STT + TTS fallback** (e.g. Groq Whisper + audio TTS) so voice input works on iOS Chrome and speaking speed (`1.3×`) is identical on every device.
3. **Hybrid search (keywords + lightweight embeddings)** to improve vague queries like `"daily essentials"`.
4. **Upstash Redis rate limiting** so limits persist across Vercel serverless instances.
