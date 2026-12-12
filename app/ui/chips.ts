import type { Lang } from "./types.ts";

// Quick answers for the assistant's question. Only offered for question types whose answers are safe to guess.
export function answerChips(reply: string, lang: Lang): string[] {
  const question = reply.match(/[^.!?।]*\?\s*$/)?.[0].trim();
  if (!question) return [];
  const hi = lang === "hi-IN";

  if (/budget|price range|spend|बजट/i.test(question)) {
    return hi
      ? ["Rs 500 तक", "Rs 1,000 तक", "Rs 2,000 तक", "Rs 5,000 तक"]
      : ["Under Rs 500", "Under Rs 1,000", "Under Rs 2,000", "Under Rs 5,000"];
  }
  if (/who .*for\b|for whom|किसके लिए/i.test(question)) {
    return hi ? ["मेरे लिए", "मम्मी के लिए", "पापा के लिए", "दोस्त के लिए"] : ["For me", "My mom", "My dad", "A friend"];
  }
  if (/\b(men|women|male|female)\b|पुरुष|महिला/i.test(question)) {
    return hi ? ["पुरुष के लिए", "महिला के लिए"] : ["For men", "For women"];
  }
  if (/^(would you like|do you want|shall i|should i|want me to|can i|क्या मैं)/i.test(question)) {
    return hi ? ["हाँ", "नहीं, धन्यवाद"] : ["Yes please", "No, thanks"];
  }
  return [];
}
