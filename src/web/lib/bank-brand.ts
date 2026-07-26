export type BankBrand = {
  id: string;
  name: string;
  shortName: string;
  background: string;
  foreground: string;
};

export const BANK_BRANDS: Record<string, BankBrand> = {
  ing: {
    id: "ing",
    name: "ING Bank",
    shortName: "ING",
    background: "#ff6200",
    foreground: "#ffffff",
  },
  bt: {
    id: "bt",
    name: "Banca Transilvania",
    shortName: "BT",
    background: "#1f4e9d",
    foreground: "#ffffff",
  },
};
