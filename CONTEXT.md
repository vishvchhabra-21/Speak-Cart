# SpeakCart - Project Context

AI voice shopping assistant. The shopper talks (or types), the AI recommends real catalog products, asks short follow-up questions to narrow down, and builds the cart.

---

## 1. Product Idea

- Voice-first shopping chat for an Indian store (prices in INR).
- AI knows every product: name, price, store, category, description.
- AI shows real options first for any named need, then asks at most one short follow-up question to narrow down (no size/style questions beforehand).
- AI can add, update and remove cart items itself.
- English (`en-IN`) and Hindi (`hi-IN`) supported.

---

## 2. Hosting and Stack

| Decision | Why |
|---|---|
| **Vercel (Hobby, free)** | Best Next.js support, serverless functions keep API keys hidden, good for a portfolio link |
| **Next.js 16 (App Router) + TypeScript** | Frontend and backend in one repo, deploys to Vercel with zero config |
| **No database** | 793 products fit in memory (233 KB), so a DB adds cost and complexity for nothing |
| **No extra libraries** (only `openai` SDK) | Fewer dependencies, fewer bugs, faster cold starts |

Other free hosts considered:
- Netlify: works, but Vercel is smoother for Next.js.
- Cloudflare Pages: generous, but Next.js support is trickier.
- Render / Hugging Face Spaces: slow cold starts, better for Python.

---

## 3. AI Models (Groq first, NVIDIA backup)

- **Provider:** NVIDIA NIM (`https://integrate.api.nvidia.com/v1`).
  - OpenAI-compatible, so the official `openai` npm package works with a custom `baseURL`.
- **Main model:** `nvidia/nemotron-3-ultra-550b-a55b`.
  - Largest model on NVIDIA's live list, best accuracy, supports tool calling.
  - Tested: correct tool calls in about 2s per step.
- **Fallback model:** `nvidia/nemotron-3.5-lightning-30b-a3b`.
  - Used automatically if the main model fails or is down (about 1s per step).
- **Not retried on fallback:** quota (429) and bad key (401/403) errors, since retrying won't help.
- `meta/llama-3.3-70b-instruct` was dropped because it wasn't in NVIDIA's model list.
- **Hidden reasoning switch:** Nemotron "thinks" before answering. It is turned off with `chat_template_kwargs: { enable_thinking: false }`.
  - Main model: controlled by `NVIDIA_THINKING`. **Decision: on.**
  - Why: tested twice each way.
    - Off was about 3x faster, but it invented product details (e.g. "kadai and frypan", "tava and pressure cooker" that aren't in the catalog), ignored "add two", and once looped "मैं नेमोट्रॉन हूँ" for about 2,000 words in Hindi.
    - On was accurate and followed cart rules. Turns mostly took 2-7s, max about 19s.
  - Memory extractor: always off (with it on, the fast model used all its tokens thinking and returned nothing).
- **Groq (main provider):** OpenAI-compatible.
  - Models: `openai/gpt-oss-120b` (main reply) and `openai/gpt-oss-20b` (memory extractor).
  - Active only when `GROQ_API_KEY` is set.
  - `AI_PROVIDER` (groq or nvidia) picks which provider goes first; the other is the backup.
  - Reasoning: `reasoning_effort` medium for main replies (`GROQ_REASONING`), low for the extractor.
  - Each provider gets only its own reasoning field, since providers reject unknown fields.
  - A rejected key moves on to the next provider instead of failing the request.
- **NVIDIA vs Groq, first test without server checks (2 full runs each):**

| | NVIDIA Nemotron (reasoning on) | Groq gpt-oss-120b | Groq Qwen 3.8 |
|---|---|---|---|
| Typical turn | 3-15s | 0.5-2s | 0.5-2s |
| Said "added" but cart empty | 0 of 3 runs | 1 of 2 runs | 2 of 2 runs |
| Other issues | none | once said Rs 749 but showed a Rs 249 card | lists, ₹, weak picks |

  - First decision: NVIDIA first, because saying "added" without adding is worse than slow.
- **Then Groq was fixed with server checks instead of trusting the model** (see "Reply checks" in section 7).
  - Retest of gpt-oss-120b with checks, 4 full runs: 0 fake cart claims reached the shopper, 0 wrong prices, 0 errors.
  - The checks caught and fixed fake "added" replies live (logged as `[agent] reply failed checks`).
  - Qwen with checks (2 runs): also 0 fake cart claims, so the checks work across models.
  - **Decision: Groq gpt-oss-120b first, NVIDIA as backup.**
  - Why: same accuracy in tests, and turns mostly take 0.5-2s instead of 3-15s.
- **Groq free tier limit: about 8,000 tokens per minute per model.**
  - Each call is about 2,000-2,600 tokens (system prompt + tools are about 1,700), so a turn with a search uses 2-3 calls.
  - When it's hit, the request falls to the next model and then NVIDIA, which is slower (seen as 8-28s turns in back-to-back tests).
  - Search results were trimmed (no store or category, shorter "about") to save tokens.
  - Real shoppers pause between messages, so one user rarely hits it. Several users at once will.
- **Timeouts:** 20s per AI call, no SDK retries (the fallback model acts as the retry).
  - Why: NVIDIA's free tier sometimes hangs or returns 502. A shorter timeout switches to the fallback sooner.
- **Free tiers throttle short bursts (429).** A turn makes several quick calls (search, answer, memory), which can trip it.
  - Fix: on a 429, try the next model. If everything was throttled, wait 3s and retry once.
  - Only after that does the user see the friendly "AI is busy" message.

---

## 4. Environment Variables

- Stored in `.env.local` (never committed). Template is in `.env.example`.

| Variable | Purpose |
|---|---|
| `NVIDIA_API_KEY` | Secret key from build.nvidia.com |
| `NVIDIA_MODEL` | Main model |
| `NVIDIA_MODEL_FALLBACK` | Backup model |
| `NVIDIA_BASE_URL` | NVIDIA endpoint |
| `NVIDIA_THINKING` | Hidden reasoning for the main model, `on` (chosen) or `off` |
| `GROQ_API_KEY` | Groq key (empty = disabled) |
| `GROQ_MODEL` | Groq main model, must support tool calling |
| `GROQ_MODEL_FALLBACK` | Groq small model |
| `GROQ_BASE_URL` | Groq endpoint |
| `GROQ_REASONING` | gpt-oss reasoning for main replies: low, medium (chosen) or high |
| `AI_PROVIDER` | Which provider goes first: `groq` (chosen) or `nvidia` |
| `CHAT_HISTORY_LIMIT` | How many recent messages are sent per turn (default 20) |

- On Vercel, add the same variables in Project Settings > Environment Variables.

---

## 5. Catalog and Images

- Source: `catalog/products.json` (8.6 MB, 793 products, 31 categories, base64 images).
  - The build script reads from `catalog/`, because the file was moved there.
- `npm run build:catalog` creates `data/catalog.json` (233 KB):
  - Leaves images out of the catalog.
  - Skips invalid rows (no id, no name, bad price, duplicates).
  - Trims and normalises text.
- **Product photos are shown (decision changed at the owner's request).**
  - The same script saves each base64 JPEG as `public/products/<id>.jpg` (793 files, 240px, about 6 MB total).
  - Why files and not the API: the browser already knows each product's `id`, so `lib/` and the API contract stay unchanged, and the AI never sees images.
  - Why plain `<img>` and not `next/image`: the photos are already small, and Vercel's free image optimisation has a monthly limit.
  - Served with a 7-day cache header (`next.config.ts`).
  - If a photo fails to load, the card falls back to the gradient category tile.
  - `public/products/` must be committed so Vercel can serve it. `products.json` and the catalog PDF stay in `.gitignore`.
  - Note: the photos belong to the sellers. Fine for a portfolio demo, but check rights before any commercial use.

---

## 6. Search (`lib/search.ts`)

- **Keyword scoring instead of embeddings.**
  - Why: free, instant, no extra API quota, good enough for 793 items.
  - Embeddings can be added later if results are weak.
- How a product is scored:
  - Words matched in type (weight 4), name and keywords (3), category (2), store (1.5), description (1).
  - Partial word matches get half weight.
  - Bonus when the whole phrase matches.
  - Products matching more of the query words rank higher.
- **Keyword weights (`keywordWeights`):** each word in the query also gets a weight from how rare it is in the catalog (`ln((products+1)/(products containing the word+1))`, counted over name, type, keywords, category and store).
  - Weights are scaled to average 1 per query, so a one-word query and the phrase bonus behave as before. The weight multiplies the field score, and coverage ("how much of the query matched") is weighted too, so missing the rare word hurts more than missing a common one.
  - "Who it's for" words (men, women, girl...) are common in the catalog but never a detail, so they get a floor weight. A men/women word in the query also acts as the gender filter when the model left it out.
  - Why: "moisturizer for dry skin" ranked a hair oil 5th because "skin" and "dry" counted like "moisturizer". Now it drops out of the top results and "women kurti set" finds more kurta sets. Effect is modest because most catalog words have similar frequency; the point is fewer wrong top picks, so the AI needs fewer searches.
  - Speed: about 1.3 ms per search (index and word counts are built once at startup).
- Helpers:
  - "t-shirt", "tshirt", "tee" are treated the same.
  - Simple plural handling (shoes = shoe).
  - Indian / casual synonyms (chappal, atta, specs, fridge, kurti...).
  - Common filler words removed (want, need, under, rupees...).
- Filters: category, min/max price, gender, sort (relevance, price low-high, high-low), limit (1-10).
- **Wrong category guesses are ignored:** if the best match inside the model's category scores under 60% of the best match anywhere, the category is dropped.
  - Why: the model sent `category: "Travel Essentials"` for "steel water bottle", so the real bottles in "Kitchen and Dining" were never seen and it told the shopper none existed.
- **Loose matches are dropped:** results scoring under 50% of the best match are removed before sorting.
  - Why: with "cheapest first", a Rs 33 hand sanitizer and baby bottles (they only share the word "bottle") filled the top 5 ahead of the real steel bottles.
- Only the top matches are sent to the AI, never the whole catalog, and never images.

---

## 7. AI Agent (`lib/agent.ts`, `lib/tools.ts`, `lib/prompt.ts`)

### Tools the AI can call
- `search_products`: find products (must be used before recommending). `skip_shown: true` skips products already on screen, for "more options".
- `search_sections`: a whole catalogue in ONE call (2-5 sections, up to 3 products each).
  - Why: one search per section meant 5-6 AI calls per catalogue, which blew Groq's 8k tokens/minute limit and pushed turns to 13-40s on the backup models (one of which invented a "pet bed").
- `get_product`: full details of one product.
- `add_to_cart`, `set_cart_quantity` (0 = remove), `clear_cart`.

### Prompt rules
- **Show first, ask later (owner's request).** Any named need gets products in the same reply: a spread of well-known brands, styles and prices, then at most ONE short question to narrow it down.
  - Never ask size, colour or style before showing. A question without products only when there's nothing to search ("I want to buy something").
  - Why: the old "ask 5-7 questions first" rule felt slow and unintelligent in testing.
- **One item type** ("running shoes"): 4-6 options.
- **Trip, event or life need** ("5 day Goa trip", "puppy", "gift for dad"): a catalogue of 3-5 sections (2 for pets), e.g. Beachwear, Casual outfits, Footwear, Sun care, Travel. Covers both people when asked, and thinks about quantity for the number of days.
- **Places** ("Manali", "Goa"): the AI quietly uses its own knowledge of what people usually do there to pick sections, without announcing the guess, and always mixes in everyday sections (casual outfits, footwear, travel bits).
  - Why: after the prompt used a Goa/beach example, the AI pushed beach items for every trip. Prompt and tool examples are now neutral (work trip, puppy) and the prompt says never to assume a theme the shopper didn't imply.
- **"More options"**: new products only (skip_shown), never repeats.
- No "bestselling" or "popular" claims, since the catalog has no such data.
- The category list in the prompt shows up to 5 product types per category, so the AI knows what exists (e.g. pets: dog food, cat food, toys only).
- Never ask about something already known.
- If the shopper says "add" or picks an option, add it straight away (no double confirmation).
- Only mention products returned by tools, with exact prices. Never invent prices, offers or stock.
- Describe each product only from its own name and description (testing caught the AI giving one product another's "11-piece" detail).
- If search results are weak, don't keep searching.
- Replies are spoken, so 1-3 sentences, under 50 words, at most 3 products named aloud (the cards show the rest). Catalogue replies under 35 words, sections only.
  - Why: a catalogue reply listing 5 products took about 38s to read aloud.
- Hindi replies use English digits and "Rs" (testing caught mixed Devanagari digits like "₈९९").
- A short format reminder is attached to every tool result, because the model gets wordy right after reading search results.

### The `<meta>` line (latency fix)
- Problem found in testing: separate tools for "show cards" and "save memory" added a full round trip each (about 4s), so turns took 10-30s.
- Fix: the AI ends each reply with one hidden line:
  - `<meta>{"show":[ids],"sections":[{"title":"Beachwear","ids":[...]}],"remember":{"budget":"2000"}}</meta>`
  - `sections` is used for catalogues. The API returns them as `sections: [{title, ids}]` next to `products` (added field, old clients ignore it).
- The server strips it out, uses `show` for product cards and `remember` for memory.
- Result: a question costs one AI call instead of two or three.
- Safety:
  - Card ids are only accepted if the product was found this turn, is on screen, or is in the cart (stops invented ids).
  - Broken meta is ignored, and the reply still works.
  - Cards = the model's list plus products named in the reply (up to 12). Products named outside every section go in a "More" section.
  - **The server fills catalogues itself:** every search is logged. Thin sections are topped up to 3 from the search they came from, and if the model gives under 2 sections after 2+ searches, each search becomes a section.
    - Why: models often listed one product per section, lumped food and toys into one section, or forgot sections.
  - If a catalogue request gets no sections and no real searches, the model gets one "System check" retry.

### Loop safety
- Max 6 steps and a 30s time budget per message, which keeps it inside Vercel's 60s limit.
- Max 8 searches per message (a catalogue section counts as one).
  - Why a cap: on vague requests ("gift for mom") the model once kept searching until it ran out of steps. Raised from 4 for catalogues.
- The last step adds an explicit "answer now" message. `tool_choice: none` alone made the model return blank lines.
- If the reply is still empty, one retry on the fast model.
- If that still fails, a friendly "could you tell me more" reply is used.
- `<think>` tags, markdown and spoken ids like "(id 454)" are stripped before sending.
### Reply checks (`lib/guards.ts`)

The server checks the reply instead of trusting the model. Why: faster models slip on these, and the server can prove them.
- **Fake cart claims:** the reply says "added / adding / removed / is now in your cart" but the cart didn't change.
- **Wrong prices:** every "Rs N" in the reply must be a real price of a product seen this turn (or 1-5 of it, two products together, a cart total, or a number the shopper said).
  - Compared in whole rupees, so Rs 224.1 may be said as "Rs 224" or "Rs 224.1". Cards match either form too.
  - Why: the check used to call a correct "Rs 224" wrong, and the forced rewrite came out as "Rs 224. 1".
- If either fails, the model gets one "System check" message listing the problem (with real prices) and rewrites. Only one retry, to keep it fast.
- **Cart tools blocked unless asked:** add/remove/clear only work if the shopper's message asks for a change ("add", "buy", "yes", "first one", "हाँ", "डाल दो"...).
  - Why: a Groq run added cookware to the cart when the shopper only said "around 2000 rupees".
- **One question at a time:** if a reply asks two questions, only the first is kept.
- **Cards match the words:** a product card is shown when its exact price and a word from its name are in the reply. The model's own list is used only when the reply names no product.
  - Why: models sometimes talked about a product without listing it, or listed products they never mentioned.
- **Memory from the reply is grounded too:** the model's `remember` values must share a word with what the shopper said (English), and "yes / no / value" are dropped.
- **Runaway guard:** repeated sentences are removed, and replies are capped at 4 sentences and 600 characters, so a looping model can never be read aloud for minutes.

---

## 8. Memory (`lib/memory.ts`)

Two layers so the AI keeps context across 5-7 follow-up questions:

- **Recent chat history:** last 20 messages (about 10 back-and-forths).
  - Same-role messages are merged, and history always starts with a user message (some models require this).
  - Fake roles like "system" from the browser are dropped (prompt injection guard).
- **Requirements list:** short facts like `budget`, `recipient`, `size`, `gender`.
  - Sent in the system prompt every turn, so they survive even after old messages are trimmed.
  - Max 20 facts, each value up to 150 characters.
  - **Filled by a separate extractor call** on the fast model, running at the same time as the main reply (no extra wait).
    - Why: the main model mostly ignored the `remember` field, so memory stayed empty.
    - The extractor only sees the assistant's last question plus the shopper's message, so product names in replies aren't mistaken for shopper facts.
    - Values are always stored in English, even for Hindi chats.
  - **Junk filters:**
    - Placeholder values like "not specified" or "unknown" are ignored, and `cart_*` keys are blocked.
    - Pronouns and commands as values ("she", "add it", "first one sounds good") are ignored.
    - In English chats, a fact is kept only if its value shares a word or number with what was said. This stops invented facts (testing caught "friend, 20s, size M, blue" after "add it").
- **Products on screen:** the ids of the last shown cards are sent back each turn.
  - Lets "add the first one" resolve to the correct product.
- **Current cart:** also included in the system prompt.
- Memory lives in the browser and is sent with each request, so the server stays stateless (required for serverless).

---

## 9. Cart (`lib/cart.ts`)

- Cart lines are just `{ id, quantity }`. Names and prices always come from the catalog, never from the browser or the AI.
- Max 20 per item, max 50 different items.
- Unknown ids, zero or invalid quantities are dropped. Duplicates are merged.
- Totals rounded to 2 decimals.

---

## 10. API (`app/api/chat/route.ts`)

- `POST /api/chat`
- Request: `{ message, history, cart, requirements, onScreen, lang }`
- Response: `{ reply, products, sections, cart: { items, count, total }, requirements }`
- Runs on Node.js runtime, `maxDuration` 60s.

### Input checks
- Message required, max 500 characters.
- Body max 64 KB, must be valid JSON.
- Everything from the browser is cleaned before use.

### Errors (friendly messages)
| Case | Status |
|---|---|
| Empty, too long or bad JSON | 400 |
| Body too large | 413 |
| Too many requests from one visitor | 429 + `Retry-After` |
| NVIDIA quota / rate limit hit | 429 |
| API key missing or rejected | 500 |
| NVIDIA down (after fallback) | 503 |

---

## 11. Rate Limiting (`lib/rate-limit.ts`)

- Per visitor IP: 12 messages per minute, 200 per day.
- In-memory, best effort.
  - Why: free and simple. Vercel instances don't share memory, so it is a soft guard, fine for a demo.
  - Upgrade path: Upstash Redis free tier for a solid shared limit.
- Visitor list is capped at 5000 entries to avoid memory growth.

---

## 12. Frontend (`app/ui/`)

- **No new dependencies.** Plain CSS Modules, `next/font` (Sora headings, Manrope body), React state only.
  - Why: matches "no extra libraries", and keeps the bundle small.
- **Layout: a normal shop with an AI bubble (owner's request).**
  - Shop screen (`store.tsx`): search, photo-based department shortcuts, category chips, result count, sort, 2-column grid and "Show more" (24 at a time).
  - The purple-pink "Ask SpeakCart AI" orb has its own bottom bar so it never covers products. The empty-search button opens the assistant with the search as a message.
  - Assistant screen: the voice/chat view (orb, big reply, numbered cards, chips) with the bottom bar. A labelled "Shop" pill replaces the logo in the top bar while the AI is open (plus the bag button in the bottom bar), so the way back to manual shopping is always obvious.
  - Both screens stay mounted, so the shop keeps its search, filters and scroll while the AI is open.
  - Closing the assistant stops the mic and speech. A running request continues: the bubble shows the thinking swirl, the cart toast still appears, but the reply isn't spoken.
  - The voice toggle shows in the top bar only while the assistant is open.
  - Other screens: cart sheet, history sheet.
  - Catalogue replies show one titled row of cards per section; numbering runs across sections so "add number 5" works.
  - **Cards after a reply:** new products replace the old ones. After a cart change with nothing new, the old cards stay (so the other options remain). Otherwise old cards are cleared. Why: old cards stayed on screen after "suggest more products".
- **The slim product list is sent to the browser** (`app/page.tsx`): id, name, type, price, store, category for all 793 products (no descriptions or keywords).
  - Why: a normal shop needs to browse and search everything instantly, with no extra API.
  - Cost: the page is about 187 KB before compression (roughly 35 KB gzipped). Changed from the earlier "only a few picks reach the browser" decision.
- **Shop search** (`filter.ts`): every typed word must start a word in the name, type, category or store; name hits rank higher. Simple plurals ("bottles" = "bottle").
  - Browsing with no search mixes product groups (clothes, shoes, bags, tech...) so the grid isn't 100 t-shirts first.
- **Client imports from `lib/` are type-only.** `lib/cart.ts` imports the whole catalog, so cart limits (20 per item, 50 items) are copied in `app/ui/cart.ts`.
- **State machine** (`machine.ts`): idle, listening, thinking, speaking, error. A transition table rejects impossible moves.
- **Requests** (`api.ts`): 60s timeout plus Cancel via `AbortController`. Cancel puts the typed text back.
  - Thinking shows skeleton cards and "Finding options...". After 6s it adds "Still working".
  - Errors show in the chat with Retry. 429 shows "Try again in Ns" from `Retry-After`.
- **Saved state** (`saved.ts`): `localStorage` key `speakcart:v1`, every field validated, all in try/catch, last 100 messages kept.
  - Why: the server is stateless. "Start over" clears chat, cart, memory and cards, but keeps language, voice and privacy settings.
- **Cards:** the shop and AI share a photo panel (category tile as fallback), name, INR price and Add button.
  - Seller labels are hidden on cards and in the cart to keep the focus on products. Store names still work in search. Product names are unchanged.
  - "N in cart" pill instead of a changing button label (a "+1" label was confusing in testing).
- **Cart:** local Add, stepper and remove don't call the AI. Edits are disabled while a request runs.
  - A toast shows what changed, the new total, and Undo (8s). Why 8s: 6s expired before testers could tap Undo.
- **Answer chips** (`chips.ts`): only for questions that are safe to guess (budget, who it's for, gender, yes/no).
- **Layout:** fixed app shell, only the middle scrolls. Max 480px centred. From 1024px the cart docks at the side.
  - "Show more" focuses and scrolls to the first new row. A back-to-top button appears after scrolling. AI product rows (`product-row.tsx`) support swipe and show arrows when they overflow.
  - Native smooth scrolling and scroll-linked card entrances respect reduced motion. Browsers without view timelines show the cards immediately.
  - The toast sits inside the app column, so it never runs under the dock.
  - Closed sheets stay mounted with `inert`, so they can slide and can't be tabbed into.
- **Design:** CSS variables for colours, glass, radii, timings. Glass has a solid fallback. Background blobs are gradients moved with `transform` (no blur filters, cheaper on phones). `prefers-reduced-motion` stops all animation.
- **Theme** (`theme.ts`): the header sun/moon button switches the shop, assistant and cart together. The first visit uses the device preference. An explicit choice is saved separately in `speakcart:theme` and applied before first paint to avoid a flash on reload. Photos retain a light backing because they use multiply blending.

### Voice
- **Voice mode by default (owner's request).** Opening the AI starts listening right away. After each reply is spoken, the mic reopens by itself, so the shopper never taps the mic between turns.
  - It leaves voice mode only via the keyboard button ("Exit voice mode and type"). The mic button in typing mode goes back to voice mode.
  - **Mute mic** button: stops listening without leaving voice mode. Unmute starts listening again.
  - Tapping the orb or status pill: send now while listening, interrupt while speaking, otherwise listen.
  - After 3 silent listening rounds the mic pauses itself ("Mic paused. Tap to talk"), so it isn't always on.
  - Closing the AI stops the mic and speech. Blocked mic or no network leaves voice mode and opens typing.
  - What you say shows live under the orb (no full-screen overlay any more, which would have covered the products every turn).
- **Speech to text** (`mic.ts`): `SpeechRecognition` / `webkitSpeechRecognition`, continuous with interim results, `en-IN` or `hi-IN`.
  - **Ends after 2.5s of silence** (own timer), max 30s per turn. Why: the browser's default ended after about 1s of pause and cut shoppers off.
  - Errors in plain words (blocked mic, no speech, no network...). Typing always works.
  - Waveform is CSS only, so there is no second microphone stream.
- **Text to speech** (`speech.ts`): `speechSynthesis` at 1.15× for both languages (owner lowered it from 1.3×), cancel before speaking, prefers an en-IN / hi-IN voice, Hindi voice when the reply is in Devanagari.
  - "Rs 499" is spoken as "499 rupees" / "499 रुपये".
  - Unlocked by the first tap (browsers block audio before that). Respects the voice toggle. Tapping the orb or mic stops speech.
  - Replies are also shown as text in an `aria-live` region.
- One-time privacy note: browser speech recognition may send audio to the browser maker's server.
- Works best in Chrome and Edge over HTTPS (or `localhost`). Mobile browsers block Web Speech recognition on plain HTTP LAN links; Chrome on iOS also has limited `SpeechRecognition` support.

### Where the code differs from the frontend prompt
- Cart tools only work when the shopper asks, so a reply changes the cart only after "add", "yes", "first one"...
- `Retry-After` is sent only by the per-visitor limiter, not when the AI provider is throttled.
- Question-only replies return `products: []` and clear old cards (old cards stay only after a cart change that brings no new products, so stale picks never linger).
- Cart limits are copied on the client (see above).
- The catalog source moved to `catalog/products.json`.
- The prompt said "no product images". Real photos were added later at the owner's request (see section 5).
- The prompt's voice-first home (chips, "Picked for you", category tiles) was replaced by a normal shop with an AI bubble, at the owner's request.

---

## 13. Code Style

- Simple, short names (`cart`, `search`, `memory`, `runAgent`, `checkLimit`).
- Small single-purpose files in `lib/`.
- Relative `.ts` imports in `lib/`, so the same files run in Next.js and in Node's built-in test runner.
- No TypeScript features Node can't strip (no enums, no constructor parameter properties).

---

## 14. Testing

- `npm test`: Node's built-in test runner, no extra libraries (59 tests).
- `scripts/try-catalog.ts`: live checks for Goa trip, puppy, t-shirt (no questions first), "more options" and gift for dad.
- `scripts/try-chat.mjs` now counts problems automatically: fake cart claims, prices not on any card or cart, and errors.
  - Covers search, cart, memory (including junk filters), rate limit, tools, search cap and reply parsing.
- `scripts/probe-model.mjs`: checks a model answers, makes tool calls, and compares speed with reasoning on and off.
- `scripts/try-chat.mjs`: full multi-turn conversations (English gift flow, direct "add" request, Hindi Goa trip) against a running server.
  - Also checks cart prices match the catalog, and tests the validation and rate limit.
- `scripts/try-extract.ts`: shows raw memory-extractor output.
- `scripts/try-turn.ts`: replays the vague "gift for mom" turn several times to catch blank replies.
- `scripts/trace-turn.ts`: replays one turn and prints every tool call the model makes (watches provider requests, no `lib/` changes).

### What testing found and fixed
- Memory was rarely saved. Fixed with the separate extractor call.
- Replies came back as long markdown lists. Fixed with stricter rules, the format reminder on tool results, and server-side cleanup.
- Blank replies on vague requests. Fixed with the search cap and the "answer now" final step.
- "Add two t-shirts" asked for confirmation. Fixed with the "add straight away" rule.
- Slow turns (10-35s). Fixed by cutting extra tool round trips and turning hidden reasoning off.
- The extractor returned nothing. Fixed by turning its reasoning off.
- Junk and invented memory values. Fixed with the placeholder filter and the grounding check.
- The AI mixed up details between two products. Fixed with a prompt rule.
- Mixed Devanagari digits in Hindi prices. Fixed with a prompt rule.
- Burst 429s from NVIDIA's free tier. Fixed with try-next-model plus a wait-and-retry.
- Reasoning off looped endlessly in Hindi. Fixed by choosing reasoning on, plus the runaway guard.
- Groq models claimed "added to cart" without adding, said wrong prices, added items nobody asked for, and asked two questions at once. Fixed with the reply checks.
- Cards were missing for products the reply named, or shown for products it didn't. Fixed by matching cards to the spoken price and name.
- The model copied the prompt's `{"key":"value"}` example into memory. Fixed by dropping placeholder values.
- "No steel water bottle under Rs 600" (there are four), and "पानी की बोतल" returned travel bottles. Fixed by ignoring wrong category guesses and dropping loose matches. Verified 3/3 English runs and the Hindi request.
- Decimal prices (Rs 224.1) were flagged as wrong and split into "Rs 224. 1". Fixed by comparing whole rupees and not splitting sentences at a decimal point.
- "Show me more options" added a t-shirt to the cart ("more" counted as cart intent). Fixed: browsing phrases ("more options", "suggest") don't unlock cart tools unless "add/buy/cart" is also said.
- Goa trip gave one top and bottom each; puppy gave one toy. Fixed with catalogue rules, `search_sections`, and server-filled sections. Now 4 sections x 3 products.

---

## 15. Project Structure

```
app/
  api/chat/route.ts   API endpoint
  layout.tsx          font, metadata, global styles
  page.tsx            server: sends slim catalog, renders Shop
  globals.css         design tokens, glass, focus, reduced motion
  ui/
    shop.tsx          client root: state, send, voice, cart, sheets
    machine.ts        voice/thinking state machine
    api.ts            sendChat with errors and Retry-After
    saved.ts          localStorage load/save
    cart.ts           local cart edits, limits, change text
    mic.ts            speech to text
    speech.ts         text to speech
    chips.ts          answer chips from a question
    text.ts           English/Hindi labels and quick chips
    theme.ts          initial colour scheme and saved light/dark choice
    format.ts         rupees, Hindi check, short names
    groups.ts         category to group and tabs
    types.ts          shared types
    filter.ts         shop search, sort and group mixing
    top-bar, store, talk, bottom-bar, product-row, card, cart-view,
    history, sheet, toast, orb, wave, art, icons (.tsx + .module.css)
lib/
  catalog.ts          load catalog, categories, lookup by id
  search.ts           keyword search
  cart.ts             cart rules and totals
  memory.ts           history and requirements
  tools.ts            tools the AI can call
  prompt.ts           system prompt
  agent.ts            AI loop and reply parsing
  guards.ts           reply checks: cart claims, prices, cart intent, cards
  llm.ts              Groq + NVIDIA clients with fallback and retry
  rate-limit.ts       per-visitor limit
data/catalog.json     lean catalog (committed)
public/products/      product photos <id>.jpg, made by build:catalog (committed)
scripts/              catalog build, model probe, chat and extractor tests
tests/                unit tests
```

---

## 16. Status

- **Backend: done.**
  - 59/59 unit tests pass, type check clean, production build OK.
  - Groq gpt-oss-120b first, NVIDIA as backup.
  - Final live run (reasoning on): 0 errors, accurate products and prices, follow-up questions work, memory clean, cart actions correct, Hindi works.
- **Frontend: done.**
  - Build OK. Checked in the browser: typed flow, voice flow (simulated recognizer), mic denied, mic network error, Hindi, add then Undo, cart sheet (stepper, remove, empty, Escape, focus return), history and Start over, rate-limit error, Retry, slow thinking and Cancel, reduced motion, smooth/animated scrolling, seller labels hidden on cards and cart, 7 photo department tabs, AI carousel arrows, light/dark mode toggle (persisted in `speakcart:theme`), 320px, 390px, 730px and 1120px/1280px with the dock.
  - Phone testing: tested over LAN HTTP (confirmed mobile browsers block voice input without HTTPS on both iOS and Android) and via temporary Cloudflare HTTPS tunnel.
- Next: Vercel deploy and README.
- Known limits:
  - Search ranking is still keyword-based, so very vague requests ("daily essentials") return few or loose matches.
  - Speed on the free tier: a single turn is 1.5-7s, but back-to-back turns hit Groq's 8k tokens/minute limit and fall to NVIDIA (15-35s). A paid Groq tier (or fewer reasoning tokens) is the real fix.
  - Speech synthesis speed (`u.rate = 1.15` in `speech.ts`) is requested in the browser, but phone TTS engines do not always honour it exactly.
  - Browser `SpeechRecognition` requires HTTPS on phones and has limited support in Chrome on iOS (no server-side STT fallback yet).
  - "Add two t-shirts" may pick two different t-shirts instead of 2 of the same one.

