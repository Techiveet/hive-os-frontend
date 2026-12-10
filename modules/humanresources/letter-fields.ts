export const letterFieldTypes = {
  text: "Short text",
  multiline: "Long text",
  number: "Number",
  currency: "Amount",
  date: "Date",
  "datetime-local": "Date and time",
  time: "Time",
  email: "Email address",
  tel: "Phone number",
  url: "Website URL",
  checkbox: "Yes or no",
  select: "Choose one",
  multiselect: "Choose several",
} as const;

export type LetterFieldType = keyof typeof letterFieldTypes;
export type LetterField = {
  key: string;
  label: string;
  type: LetterFieldType;
  required: boolean;
  options?: string[];
};

export type LetterFieldValues = Record<string, string | string[]>;
export const letterFieldToken = (key: string) => "{{field:" + key + "}}";

export function mergeLetterFields(
  html: string,
  fields: LetterField[],
  values: LetterFieldValues,
) {
  if (!fields.length || typeof DOMParser === "undefined") return html;

  const document = new DOMParser().parseFromString(html, "text/html");
  const known = new Set(fields.map((field) => field.key));
  const nodes = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const textNodes: Node[] = [];
  while (nodes.nextNode()) textNodes.push(nodes.currentNode);
  const pattern = /\{\{field:([a-z][a-z0-9_]{0,47})\}\}/g;

  for (const node of textNodes) {
    const text = node.textContent ?? "";
    const matches = [...text.matchAll(pattern)].filter((match) =>
      known.has(match[1]),
    );
    if (!matches.length) continue;
    const content = document.createDocumentFragment();
    let offset = 0;
    for (const match of matches) {
      content.append(text.slice(offset, match.index));
      const value = values[match[1]];
      const lines = (
        Array.isArray(value) ? value.join(", ") : (value ?? "")
      ).split(/\r?\n/);
      lines.forEach((line, index) => {
        if (index) content.append(document.createElement("br"));
        content.append(line);
      });
      offset = match.index + match[0].length;
    }
    content.append(text.slice(offset));
    node.parentNode?.replaceChild(content, node);
  }
  return document.body.innerHTML;
}
