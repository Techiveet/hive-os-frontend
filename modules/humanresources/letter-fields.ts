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

export function formatLetterFieldValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value.join(", ") : (value ?? "");
}

export function replaceLetterFieldTokens(
  html: string,
  render: (key: string, ownerDocument: Document) => Node | string,
) {
  if (!html.includes("{{field:") || typeof DOMParser === "undefined") return html;

  const document = new DOMParser().parseFromString(html, "text/html");
  const nodes = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const textNodes: Node[] = [];
  while (nodes.nextNode()) textNodes.push(nodes.currentNode);
  const pattern = /\{\{field:([a-z][a-z0-9_]{0,47})\}\}/g;

  for (const node of textNodes) {
    const text = node.textContent ?? "";
    const matches = [...text.matchAll(pattern)];
    if (!matches.length) continue;
    const content = document.createDocumentFragment();
    let offset = 0;
    for (const match of matches) {
      content.append(text.slice(offset, match.index));
      content.append(render(match[1], document));
      offset = match.index + match[0].length;
    }
    content.append(text.slice(offset));
    node.parentNode?.replaceChild(content, node);
  }
  return document.body.innerHTML;
}

export function mergeLetterFields(
  html: string,
  fields: LetterField[],
  values: LetterFieldValues,
) {
  const known = new Set(fields.map((field) => field.key));
  return replaceLetterFieldTokens(html, (key, document) => {
    if (!known.has(key)) return letterFieldToken(key);
    const content = document.createDocumentFragment();
    formatLetterFieldValue(values[key]).split(/\r?\n/).forEach((line, index) => {
      if (index) content.append(document.createElement("br"));
      content.append(line);
    });
    return content;
  });
}
