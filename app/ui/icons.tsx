const circle = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;

const PATHS = {
  cart: "M3 4h2l2.2 10.5a2 2 0 0 0 2 1.5h7.6a2 2 0 0 0 2-1.6L20 8H6.2 " + circle(9.5, 20, 1.2) + circle(17, 20, 1.2),
  mic: "M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z M5 11a7 7 0 0 0 14 0 M12 18v3",
  micOff: "M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z M5 11a7 7 0 0 0 14 0 M12 18v3 M4 4l16 16",
  keyboard: "M3 7h18v11H3z M7 11h.01 M11 11h.01 M15 11h.01 M7 14.5h10",
  home: "M4 11l8-7 8 7 M6 9.5V20h12V9.5 M10 20v-5h4v5",
  history: "M4 6h16 M4 12h16 M4 18h10",
  close: "M6 6l12 12 M18 6L6 18",
  plus: "M12 5v14 M5 12h14",
  minus: "M5 12h14",
  trash: "M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13",
  send: "M4 12l16-8-6 16-2.5-6.5L4 12z",
  soundOn: "M4 9v6h4l5 4V5L8 9H4z M16.5 8.5a5 5 0 0 1 0 7 M19 6a8.5 8.5 0 0 1 0 12",
  soundOff: "M4 9v6h4l5 4V5L8 9H4z M17 9l5 6 M22 9l-5 6",
  moon: "M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z",
  sun: circle(12, 12, 4) + " M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5",
  stop: "M7 7h10v10H7z",
  search: circle(11, 11, 6.5) + " M16 16l4.5 4.5",
  grid: "M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z",
  next: "M9 5l7 7-7 7",
  prev: "M15 5l-7 7 7 7",
  up: "M12 20V4m-7 7 7-7 7 7",
  down: "M12 4v16m-7-7 7 7 7-7",
  sort: "M8 20V4M4 8l4-4 4 4m4-4v16m-4-4 4 4 4-4",
  bag: "M5 8h14l-1.2 12H6.2L5 8z M9 8V6.5a3 3 0 0 1 6 0V8",
};

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

export const ART_PATHS = {
  clothes: "M8.5 3.5L4 6l1.8 3.6 2.2-.9V20h8V8.7l2.2.9L20 6l-4.5-2.5c-.6 1.4-2 2.3-3.5 2.3s-2.9-.9-3.5-2.3z",
  shoes: "M3 16.5V11l4 1 3.5-4 3.5 4.5 5 1.2a2 2 0 0 1 1.5 2v.8H3z M3 19.5h18",
  bags: "M5 8.5h14l-1 11.5H6L5 8.5z M9 8.5V7a3 3 0 0 1 6 0v1.5",
  travel: "M4.5 8h15v11h-15z M9 8V5h6v3 M8 19v1.5 M16 19v1.5 M12 11v5",
  accessories: circle(12, 12, 4.5) + " M9.5 8.2l.8-4.2h3.4l.8 4.2 M9.5 15.8l.8 4.2h3.4l.8-4.2 M12 10v2l1.5 1",
  tech: "M7.5 3h9a1.5 1.5 0 0 1 1.5 1.5v15a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19.5v-15A1.5 1.5 0 0 1 7.5 3z M11 18h2",
  appliances: "M9 3v4.5 M15 3v4.5 M6.5 7.5h11V11a5.5 5.5 0 0 1-11 0V7.5z M12 16.5V21",
  kitchen: "M4 10.5h16 M5.5 10.5v5a4 4 0 0 0 4 4h5a4 4 0 0 0 4-4v-5 M9.5 7c0-1 1-1 1-2.2 M13.5 7c0-1 1-1 1-2.2 M2.5 11.5h1.5 M20 11.5h1.5",
  food: "M3.5 10h17l-2 9h-13l-2-9z M7.5 10l3-5.5 M16.5 10l-3-5.5 M9.5 13.5v2.5 M14.5 13.5v2.5",
  beauty: "M9 10.5h6V21H9z M10 10.5V6.5l4-3v7",
  care: "M12 20.5s-7-4.3-7-9.7A4 4 0 0 1 12 8.3a4 4 0 0 1 7 2.5c0 5.4-7 9.7-7 9.7z M12 11.5v4 M10 13.5h4",
  cleaning: "M12 3l1.7 4.3L18 9l-4.3 1.7L12 15l-1.7-4.3L6 9l4.3-1.7z M18 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z",
  bedding: "M3 18.5V7 M3 14h18v4.5 M21 14v-1a3 3 0 0 0-3-3h-7.5v4 " + circle(6.7, 11.6, 1.6),
  office: "M4.5 19.5l3.8-.9L19 7.9 16.1 5 5.4 15.7l-.9 3.8z M14 7l3 3",
  fitness: "M6.5 7v10 M3.5 9.5v5 M17.5 7v10 M20.5 9.5v5 M6.5 12h11",
  baby: "M10 3h4 M9 6h6 M9 6l-1 3v10a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2V9l-1-3 M8 12.5h8",
  pets:
    circle(8.5, 7.5, 1.6) +
    circle(15.5, 7.5, 1.6) +
    circle(5.5, 12, 1.5) +
    circle(18.5, 12, 1.5) +
    " M12 12.5c-3 0-5.2 3.6-4.2 5.7.8 1.6 2.6 1.3 4.2.8 1.6.5 3.4.8 4.2-.8 1-2.1-1.2-5.7-4.2-5.7z",
};
