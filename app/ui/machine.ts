// One state machine for the orb, waveform, labels and voice. Every visual reads `phase`.

export type Phase = "idle" | "listening" | "thinking" | "speaking" | "error";

export interface Voice {
  phase: Phase;
  interim: string;
  error: string;
  slow: boolean;
}

export type VoiceEvent =
  | { type: "listen" }
  | { type: "hear"; text: string }
  | { type: "think" }
  | { type: "slow" }
  | { type: "speak" }
  | { type: "done" }
  | { type: "fail"; error: string };

const ALLOWED: Record<Phase, VoiceEvent["type"][]> = {
  idle: ["listen", "think", "fail"],
  listening: ["hear", "think", "fail", "done"],
  thinking: ["slow", "speak", "done", "fail"],
  speaking: ["listen", "think", "done"],
  error: ["listen", "think", "done", "fail"],
};

export const START: Voice = { phase: "idle", interim: "", error: "", slow: false };

export function reduce(state: Voice, event: VoiceEvent): Voice {
  if (!ALLOWED[state.phase].includes(event.type)) return state;
  switch (event.type) {
    case "listen":
      return { ...START, phase: "listening" };
    case "hear":
      return { ...state, interim: event.text };
    case "think":
      return { ...START, phase: "thinking" };
    case "slow":
      return { ...state, slow: true };
    case "speak":
      return { ...START, phase: "speaking" };
    case "done":
      return START;
    case "fail":
      return { ...START, phase: "error", error: event.error };
  }
}
