# Build the Cartly frontend

## Role and goal
You are a senior product designer and frontend engineer. Build the frontend for Cartly, a voice-first AI shopping assistant, on top of the backend already in this repo. It should feel futuristic, calm and premium, and work first on a phone.

Before writing code, read CONTEXT.md, app/api/chat/route.ts and lib/ (agent, tools, prompt, cart, memory, catalog). The code wins over this prompt if they disagree; tell me where they do.

## Rules
- Next.js App Router + TypeScript, already set up. Add NO new dependencies (no Tailwind, UI kit or animation library). Use plain CSS or CSS Modules.
- Do not change lib/ or the API contract without asking me first.
- Small single-purpose files, short simple names, as in CONTEXT.md.
- Never expose an API key to the browser. Do not print or edit .env.local.
- Draw an original design. The reference is a voice shopping concept: copy the interaction idea, not its artwork, photos, brand or exact layout.

## API contract (existing)
POST /api/chat
Request: { message (max 500 chars), history: [{role: "user"|"assistant", content}], cart: [{id, quantity}], requirements: {key: value}, onScreen: [product ids now visible], lang: "en-IN"|"hi-IN" }
Response: { reply, products (0-6: id, category, type, name, price_inr, store, description, keywords), cart: {items: [{id, quantity, name, price_inr, store, category, line_total}], count, total}, requirements }
Errors: { error } with status 400, 413, 429 (may send Retry-After), 500 or 503. Show the error text in the chat with a Retry button.

The server is stateless. Keep history, cart, requirements and onScreen in the browser, save them to localStorage inside try/catch, and offer "Start over".

## Screens (one page, smooth transitions)
1. Home
   - Top bar: Cartly wordmark, language switch (EN / हिं), voice on/off, cart button with count badge.
   - A row of quick-prompt chips ("Under Rs 500", "Gift ideas", "Goa trip packing", "Daily essentials"). Tapping one sends it as a message.
   - "Picked for you": horizontal product cards, chosen on the server in page.tsx from lib/catalog. Send only those few products to the browser, never the whole catalog.
   - Category tabs with tiles. A tile sends "Show me <category>".
   - A floating pill with the AI orb: "Tap the orb to start talking".
2. Listening
   - Calm full-screen gradient, large orb in the centre, state label, live interim transcript.
3. Conversation
   - Mini orb and waveform at the top. The latest reply in large type, centred.
   - Product cards below it in a horizontal scroller, numbered 1, 2, 3 so "add the second one" is easy to say.
   - When the reply is only a question, keep the previous cards. Show answer chips only if they can be derived safely.
4. Cart sheet (slides up)
   - Lines with quantity stepper and remove, total in INR, empty state. No fake checkout: a "Demo only" note instead.
5. Chat history sheet with the full transcript.

Persistent bottom bar: chat history button | wide pill with waveform and mic, plus a keyboard toggle for typing | home button.

## Visual system
- Background: soft, slowly drifting gradient of lavender #DCD9F2, mist blue #D5E4F0 and blush #F3DDE6 over #F4F5FA.
- Text: deep ink #1E1B26. Primary buttons: ink with white text.
- Surfaces: frosted glass (translucent white, backdrop blur, 1px light border, soft shadow) with a solid fallback. Radius 20-28px, pill buttons.
- Orb: layered radial gradients, violet #7C5CFF to magenta #E0529C to deep plum, pure CSS.
- One clean sans font through next/font. Generous spacing, few words per screen.
- Define colours, radii and timings as CSS variables.

## Orb and voice states
Make one state machine and drive every visual from it:
- idle: slow breathing.
- listening: orb swells, ripple rings, waveform moves, interim text shown.
- thinking: swirl, "Finding options...", skeleton cards. After 6 s add "Still working, this can take a moment". Offer Cancel (AbortController); time out at 60 s.
- speaking: orb pulses; tapping the orb or mic stops speech immediately.
- error: orb dims, clear message, text input ready.
The waveform is a CSS animation. Do not open a second microphone stream just to draw it.

## Speech
- Input: SpeechRecognition || webkitSpeechRecognition, lang from the switch, interim results on, tap to talk. Handle unsupported, permission denied, no speech and network errors in plain words. Typing must always work.
- Output: speechSynthesis. Cancel before speaking, prefer a matching en-IN or hi-IN voice, use Hindi when the reply is in Devanagari, handle voiceschanged, respect the voice toggle. Start audio only after a user tap.
- Always show the reply as text too, in an aria-live region.
- Tell users once that the browser may send their audio to a server for recognition.

## Product data: stay honest
- There are no product images, ratings, reviews, stock, discounts or delivery data. Do not invent any of them.
- Draw a placeholder per category group: soft gradient tile with a simple inline SVG icon.
- A card shows: placeholder, name (2 lines), store (hide if empty), price as Rs with Indian digit grouping, and an Add button.

## Cart behaviour
- The assistant adds items straight away (keep this). When a reply changes the cart, show a toast: what changed, new total, and Undo.
- Add, stepper and remove buttons update the local cart without calling the AI. Limits: 20 per item, 50 different items.
- While a request is running, disable cart edits so the response cannot overwrite them.

## Quality bar
- Mobile first at 390px, no sideways page scroll. On desktop, centre the app (max 480px) and dock the cart at the side from 1024px.
- 44px touch targets, visible keyboard focus, readable contrast, labelled icon buttons.
- Respect prefers-reduced-motion. Animate only transform and opacity; keep blur layers few so mid-range phones stay smooth.

## Also fix
scripts/build-catalog.mjs reads products.json from the project root, but the file is now in catalog/. Update the path.

## How to work
1. Reply with a short plan and file list first.
2. Build in this order: layout and theme, typed chat with cards and cart, voice, animations, polish.
3. Run npm test and npm run build. Run the app and check: typed flow, mic flow, mic denied, Hindi, add then Undo, rate-limit error, 390px and desktop.
4. Update CONTEXT.md, and tell me plainly what you could not test.
