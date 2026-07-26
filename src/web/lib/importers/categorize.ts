import type { Category, CategoryRule } from "../types";

export type CategoryGuess = {
  categoryId: string | null;
  confidence: "learned" | "tagged" | "needs_check";
  pattern: string;
};

type Rule = { pattern: RegExp; concepts: string[] };

// Keyword → concept rules, matched against the (diacritics-stripped) merchant
// description. Concepts are matched against category NAMES (always the
// English default label, regardless of the active UI language — translation
// is a display-only concern, see lib/i18n).
const RULES: Rule[] = [
  { pattern: /ROUND ?UP/, concepts: ["roundup"] },
  { pattern: /ECONOMII|SAVING/, concepts: ["savings", "brokerage"] },
  { pattern: /REFUND/, concepts: ["refund"] },
  { pattern: /RETRAGERE DE NUMERAR|\bATM\b/, concepts: ["cash withdrawal", "atm"] },
  { pattern: /RATA CREDIT|\bCREDIT\b|IMPRUMUT/, concepts: ["personal loans", "credit card payments"] },
  {
    pattern: /ASOCIATIA DE PROPRIETARI|INTRETINERE|APARTAMENT|CHIRIE/,
    concepts: ["hoa fees", "rent"],
  },
  { pattern: /STB\b|METROREX|TRANSPORT/, concepts: ["public transit"] },
  { pattern: /CFR CALATORI|SNTFC/, concepts: ["public transit"] },
  { pattern: /UBER|BOLT\b|TAXI/, concepts: ["rideshare"] },
  {
    pattern:
      /MEGAIMAGE|MEGA IMAGE|LIDL|KAUFLAND|CARREFOUR|AUCHAN|PENNY|PROFI\b|SEZAMO|FRESHFUL|BRINGO/,
    concepts: ["groceries"],
  },
  { pattern: /GLOVO|TAZZ/, concepts: ["takeout"] },
  {
    pattern:
      /FARMACI|CATENA|HELPNET|SENSIBLU|DR\.? ?MAX|SANATATE|MEDLIFE|REGINA MARIA|CLINICA|SPITAL|DENT/,
    concepts: ["prescriptions", "doctor visits", "dental"],
  },
  {
    pattern:
      /YOUTUBE|NETFLIX|SPOTIFY|HBO|DISNEY|APPLE\.COM\/BILL|GOOGLE ?\*|PATREON|TWITCH|ABONAMENT/,
    concepts: ["streaming services", "subscriptions"],
  },
  {
    pattern: /DIGI\b|ORANGE|VODAFONE|TELEKOM|YOXO/,
    concepts: ["internet", "phone"],
  },
  {
    pattern: /ENGIE|ELECTRICA|HIDROELECTRICA|E\.?ON|ENEL|PPC\b|APA NOVA/,
    concepts: ["electricity", "water", "gas"],
  },
  { pattern: /OMV|PETROM|ROMPETROL|\bMOL\b|LUKOIL|SOCAR|BENZINA|CARBURANT/, concepts: ["fuel"] },
  {
    pattern:
      /RESTAURANT|MCDONALD|\bKFC\b|STARBUCKS|5 TO GO|COFFEE|CAFE\b|PIZZA|BISTRO|PUB\b/,
    concepts: ["restaurants", "coffee"],
  },
  {
    pattern: /CINEMA|TEATR|CONCERT|STEAM\b|PLAYSTATION|EPIC GAMES/,
    concepts: ["events", "games", "hobbies"],
  },
  {
    pattern: /BOOKING|AIRBNB|WIZZ|RYANAIR|TAROM|HOTEL/,
    concepts: ["hotels", "flights", "vacation spending"],
  },
  {
    pattern:
      /EMAG|ALTEX|IKEA|DEDEMAN|LEROY|ANSWEAR|ZARA|H&M|MASSIMO|BERSHKA|PULL&BEAR|ABOUT YOU|DDTECH|SHOPIFY/,
    concepts: ["electronics", "clothing", "household goods", "general purchases"],
  },
  { pattern: /COMISION/, concepts: ["bank fees"] },
  { pattern: /INDEMNIZATIE|SALARI|SALARY|PAYCHECK|INCASARE OP|VENIT/, concepts: ["salary", "income"] },
];

const MERCHANT_PATTERNS: { pattern: RegExp; key: string }[] = [
  { pattern: /ROUND ?UP/, key: "ROUND UP" },
  { pattern: /YOUTUBE|GOOGLE ?\*YOUTUBE/, key: "YOUTUBE" },
  { pattern: /APPLE\.COM\/BILL/, key: "APPLE BILL" },
  { pattern: /NETFLIX/, key: "NETFLIX" },
  { pattern: /SPOTIFY/, key: "SPOTIFY" },
  { pattern: /STB\b|STB SA/, key: "STB" },
  { pattern: /METROREX/, key: "METROREX" },
  { pattern: /CFR CALATORI|SNTFC/, key: "CFR" },
  { pattern: /SEZAMO/, key: "SEZAMO" },
  { pattern: /MEGAIMAGE|MEGA IMAGE/, key: "MEGA IMAGE" },
  { pattern: /DIGI\b|DIGI ROMANIA/, key: "DIGI" },
  { pattern: /ORANGE|YOXO/, key: "ORANGE" },
  { pattern: /EMAG|PAYU\*EMAG/, key: "EMAG" },
  { pattern: /ALTEX|PAYU\*ALTEX/, key: "ALTEX" },
  { pattern: /ASOCIATIA DE PROPRIETARI/, key: "ASOCIATIA DE PROPRIETARI" },
  { pattern: /RATA CREDIT/, key: "RATA CREDIT" },
  { pattern: /COMISION/, key: "COMISION" },
  { pattern: /RETRAGERE DE NUMERAR|\bATM\b/, key: "ATM" },
  { pattern: /INDEMNIZATIE/, key: "INDEMNIZATIE" },
];

// Uppercase and strip diacritics so "Sănătate" matches "SANATATE".
export function normalizeText(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function merchantKey(description: string): string {
  const desc = normalizeText(description);
  for (const item of MERCHANT_PATTERNS) {
    if (item.pattern.test(desc)) return item.key;
  }
  const cleaned = desc
    .replace(/PLATA LA POS(?: NON-BT)? CU CARD VISA|PLATA LA POS|POS|EPOS|ATM\/POS/g, " ")
    .replace(/\b\d{2}\/\d{2}\/\d{4}\b/g, " ")
    .replace(/\b\d{6,}\b/g, " ")
    .replace(/\b(RON|RRN|TID|REF|OD|NULL|RO)\b/g, " ")
    .replace(/[^A-Z0-9 *./-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.split(" ").slice(0, 3).join(" ") || "UNKNOWN";
}

// Concept matching includes the parent category's name (e.g. "food" concept
// also matches a "Groceries" child whose parent is "Food") — parent looked up
// from the full category list since the API doesn't denormalize it.
function categoryLabel(category: Category, byId: Map<string, Category>): string {
  const parent = category.parent_id ? byId.get(category.parent_id) : undefined;
  return normalizeText(`${parent?.name ?? ""} ${category.name}`);
}

function findConceptCategory(
  concepts: string[],
  type: "income" | "expense",
  categories: Category[],
  byId: Map<string, Category>,
): string | null {
  const candidates = categories
    .filter((c) => !c.archived && c.kind === type)
    .map((c) => ({ id: c.id, label: categoryLabel(c, byId) }));

  for (const concept of concepts) {
    const wanted = normalizeText(concept);
    const hit = candidates.find(
      (c) => c.label.includes(wanted) || (wanted.length >= 3 && wanted.includes(c.label)),
    );
    if (hit) return hit.id;
  }
  return null;
}

export function guessCategory(
  description: string,
  type: "income" | "expense",
  categories: Category[],
  learnedRules: CategoryRule[] = [],
): CategoryGuess {
  const desc = normalizeText(description);
  const key = merchantKey(description);
  const byId = new Map(categories.map((c) => [c.id, c]));

  const learned = learnedRules.find(
    (rule) =>
      rule.kind === type &&
      (key === rule.pattern || desc.includes(rule.pattern)) &&
      categories.some((cat) => cat.id === rule.category_id && !cat.archived),
  );
  if (learned) {
    return { categoryId: learned.category_id, confidence: "learned", pattern: key };
  }

  for (const rule of RULES) {
    if (!rule.pattern.test(desc)) continue;
    const hit = findConceptCategory(rule.concepts, type, categories, byId);
    if (hit) return { categoryId: hit, confidence: "tagged", pattern: key };
  }

  const direct = categories.find(
    (category) =>
      !category.archived &&
      category.kind === type &&
      categoryLabel(category, byId).length >= 4 &&
      desc.includes(categoryLabel(category, byId)),
  );
  return {
    categoryId: direct?.id ?? null,
    confidence: direct ? "tagged" : "needs_check",
    pattern: key,
  };
}
