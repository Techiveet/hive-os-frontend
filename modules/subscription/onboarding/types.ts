export type SignupCatalogModule = {
  slug: string;
  name: string;
  description?: string;
  category?: string;
  tone?: string;
  recommended_plans?: string[];
  business_types?: string[];
  monthly_price_etb?: number | string | null;
  billing_type?: "module" | "addon";
  is_addon?: boolean;
  submodules?: { slug: string; name: string }[];
  submodule_count?: number;
};

export type SignupLandingTemplate = {
  id: number;
  name: string;
  slug: string;
  description?: string | null;
  is_premium: boolean;
  required_module?: string | null;
  /** One-time price added to the signup payment. 0 = included. */
  price_etb?: number;
  business_types: string[];
  preview_url: string;
};

export type BusinessTypeOption = { key: string; label: string; description?: string };

export type CatalogPlan = {
  name?: string;
  description?: string;
  monthly_price_etb?: number | string | null;
  mail_storage_quota_mb?: number | string;
  is_disabled?: boolean;
};

export type BankAccount = {
  id: string;
  label?: string;
  bank_name?: string;
  account_name?: string;
  account_number?: string;
  branch?: string | null;
  notes?: string | null;
};
