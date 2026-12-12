export const rupees = (n: number) =>
  `Rs ${n.toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;

export const isHindi = (text: string) => /[\u0900-\u097F]/.test(text);

export const shortName = (name: string, words = 5) => {
  const parts = name.split(/\s+/);
  return parts.length > words ? `${parts.slice(0, words).join(" ")}...` : name;
};
