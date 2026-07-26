export type CategoryKind = "income" | "expense";

export type Category = {
  id: string;
  name: string;
  name_key: string | null;
  kind: CategoryKind;
  parent_id: string | null;
  archived: number;
  usage_count?: number;
};

export type CategoryRule = {
  id: string;
  pattern: string;
  kind: CategoryKind;
  category_id: string;
  category_name: string;
  category_name_key: string | null;
  created_at: string;
};

export type Account = {
  id: string;
  name: string;
  institution: string | null;
  account_ref: string | null;
  currency_code: string;
  currency_symbol: string;
  decimal_places: number;
  archived: number;
};

export type Transaction = {
  id: string;
  account_id: string;
  account_name: string;
  type: CategoryKind;
  amount: number;
  currency_code: string;
  currency_symbol: string;
  decimal_places: number;
  category_id: string | null;
  category_name: string | null;
  category_name_key: string | null;
  description: string | null;
  occurred_on: string;
  source: "manual" | "import";
};

export type Me = {
  id: string;
  email: string;
  name: string;
  uuid: string;
  locale: "ro" | "en";
  timezone: string;
};
