import { useTranslation } from "@/store/use-translation";
import { AMHARIC } from "./amharic";

export type Say = (english: string, values?: Record<string, string | number>) => string;

/** The visitor's language for the sign-up pages. English text is its own key. */
export function useSay(): Say {
  const locale = useTranslation((state) => state.locale);

  return (english, values) => {
    const text = (locale === "am" && AMHARIC[english]) || english;
    return values
      ? text.replace(/\{(\w+)\}/g, (whole, key: string) => String(values[key] ?? whole))
      : text;
  };
}
