"use client";

import { useId } from "react";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { LetterSignerPicker } from "@/modules/humanresources/letter-signer-picker";

export type LetterCorrespondence = {
  attention: string;
  recipient_address: string;
  cc: string[];
  enclosures: string[];
};

export function emptyLetterCorrespondence(): LetterCorrespondence {
  return { attention: "", recipient_address: "", cc: [], enclosures: [] };
}

export function normalizeLetterCorrespondence(value: LetterCorrespondence): LetterCorrespondence {
  return {
    attention: value.attention.trim(),
    recipient_address: value.recipient_address.trim(),
    cc: [...new Set(value.cc.map((entry) => entry.trim()).filter(Boolean))],
    enclosures: [...new Set(value.enclosures.map((entry) => entry.trim()).filter(Boolean))],
  };
}

const groups = [
  { key: "cc", label: "CC (ግልባጭ)", row: "CC recipient", action: "Add CC" },
  { key: "enclosures", label: "Enclosures (አባሪ)", row: "Enclosure", action: "Add enclosure" },
] as const;

export function LetterCorrespondenceFields({ value, onChange, registry = false, scope }: {
  value: LetterCorrespondence;
  onChange: (value: LetterCorrespondence) => void;
  registry?: boolean;
  scope: string;
}) {
  const id = useId();

  return (
    <fieldset className="space-y-4 rounded-xl border border-slate-500 p-3 dark:border-slate-400">
      <legend className="px-1 text-sm font-bold">Address and distribution</legend>
      <label className="block space-y-1 text-sm">
        <span>Attention (optional)</span>
        <Input value={value.attention} maxLength={255} onChange={(event) => onChange({ ...value, attention: event.target.value })} />
      </label>
      <label className="block space-y-1 text-sm">
        <span>Recipient address (optional)</span>
        <Textarea
          rows={2}
          maxLength={600}
          value={value.recipient_address}
          onChange={(event) => onChange({ ...value, recipient_address: event.target.value })}
        />
      </label>
      {groups.map(({ key, label, row, action }) => (
        <fieldset className="space-y-2 border-t pt-2" key={key}>
          <legend className="text-sm font-semibold">{label}</legend>
          {value[key].map((entry, index) => (
            <div className="flex items-end gap-2" key={index}>
              <label className="min-w-0 flex-1 space-y-1 text-sm">
                <span>{row} {index + 1}</span>
                <Input
                  id={`${id}-${key}-${index}`}
                  maxLength={255}
                  value={entry}
                  onChange={(event) => onChange({
                    ...value,
                    [key]: value[key].map((item, offset) => offset === index ? event.target.value : item),
                  })}
                />
              </label>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="size-10 shrink-0"
                aria-label={`Remove ${row.toLowerCase()} ${index + 1}`}
                onClick={() => {
                  onChange({ ...value, [key]: value[key].filter((_, offset) => offset !== index) });
                  document.getElementById(`${id}-${key}-add`)?.focus();
                }}
              >
                <X aria-hidden="true" className="size-4" />
              </Button>
            </div>
          ))}
          {key === "cc" && value.cc.length < 20 && (
            <LetterSignerPicker
              registry={registry}
              scope={scope}
              label="Add employee to CC"
              onSelect={({ name, title }) => {
                const entry = title ? `${name} — ${title}` : name;
                if (!value.cc.some((item) => item.trim() === entry)) {
                  onChange({ ...value, cc: [...value.cc, entry] });
                }
              }}
            />
          )}
          <Button
            id={`${id}-${key}-add`}
            type="button"
            variant="outline"
            disabled={value[key].length >= 20}
            onClick={() => {
              onChange({ ...value, [key]: [...value[key], ""] });
              requestAnimationFrame(() => document.getElementById(`${id}-${key}-${value[key].length}`)?.focus());
            }}
          >
            <Plus aria-hidden="true" className="size-4" />
            {action}
          </Button>
        </fieldset>
      ))}
    </fieldset>
  );
}

export function LetterDistribution({ value }: { value: LetterCorrespondence }) {
  const details = normalizeLetterCorrespondence(value);
  if (!details.cc.length && !details.enclosures.length) return null;

  return (
    <div className="space-y-3 text-sm">
      {[groups[1], groups[0]].map(({ key, label }) => details[key].length > 0 && (
        <div key={key}>
          <p className="font-semibold">{label}</p>
          <ul className="list-disc space-y-1 pl-5">
            {details[key].map((item) => <li key={item}>{item}</li>)}
          </ul>
        </div>
      ))}
    </div>
  );
}
