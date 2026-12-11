"use client";

import { Node } from "@tiptap/core";
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import { createContext, useContext } from "react";
import { letterFieldToken, replaceLetterFieldTokens } from "@/modules/humanresources/letter-fields";

const fieldAttribute = "data-letter-field";
const fieldSelector = `span[${fieldAttribute}]`;
const fieldKeyPattern = /^[a-z][a-z0-9_]{0,47}$/;

export type LetterFieldDisplay = Record<string, { label: string; value: string }>;

export const LetterFieldDisplayContext = createContext<LetterFieldDisplay | undefined>(undefined);

function LetterFieldView({ node }: NodeViewProps) {
  const field = useContext(LetterFieldDisplayContext)?.[node.attrs.key];
  return (
    <NodeViewWrapper as="span" contentEditable={false} className="whitespace-pre-wrap break-words" title={field?.label}>
      {field?.value || (field ? `[${field.label}]` : "[Letter field]")}
    </NodeViewWrapper>
  );
}

export const LetterFieldNode = Node.create({
  name: "letterField",
  group: "inline",
  inline: true,
  atom: true,
  addAttributes() {
    return { key: { default: null } };
  },
  parseHTML() {
    return [{
      tag: fieldSelector,
      getAttrs(element) {
        const key = element.getAttribute(fieldAttribute);
        return key && fieldKeyPattern.test(key) ? { key } : false;
      },
    }];
  },
  renderHTML({ node }) {
    return ["span", { [fieldAttribute]: node.attrs.key }];
  },
  renderText({ node }) {
    return letterFieldToken(node.attrs.key);
  },
  addNodeView() {
    return ReactNodeViewRenderer(LetterFieldView, { as: "span" });
  },
});

export function loadLetterFieldsIntoEditor(html: string) {
  return replaceLetterFieldTokens(html, (key, document) => {
    const element = document.createElement("span");
    element.setAttribute(fieldAttribute, key);
    return element;
  });
}

export function serializeLetterFieldsFromEditor(html: string) {
  if (!html.includes(fieldAttribute)) return html;

  const document = new DOMParser().parseFromString(html, "text/html");
  for (const element of document.querySelectorAll(fieldSelector)) {
    const key = element.getAttribute(fieldAttribute);
    if (key && fieldKeyPattern.test(key)) element.replaceWith(letterFieldToken(key));
  }
  return document.body.innerHTML;
}
