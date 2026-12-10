"use client";

import { useState, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  letterFieldTypes,
  type LetterField,
  type LetterFieldType,
  type LetterFieldValues,
} from "./letter-fields";

const labelClass = "grid gap-1 text-sm font-medium";
const selectClass =
  "min-h-10 rounded-md border border-input bg-background px-2 text-sm text-foreground";

export function LetterFieldsPanel({
  fields,
  values,
  canDesign,
  inputForm,
  onAdd,
  onRemove,
  onInsert,
  onValue,
}: {
  fields: LetterField[];
  values: LetterFieldValues;
  canDesign: boolean;
  inputForm: RefObject<HTMLFormElement | null>;
  onAdd: (field: LetterField) => void;
  onRemove: (field: LetterField) => void;
  onInsert: (field: LetterField) => void;
  onValue: (field: string, value: string | string[]) => void;
}) {
  const [label, setLabel] = useState("");
  const [type, setType] = useState<LetterFieldType>("text");
  const [choices, setChoices] = useState("");
  const [required, setRequired] = useState(false);
  const [fieldError, setFieldError] = useState("");
  const needsChoices = type === "select" || type === "multiselect";

  if (!canDesign && !fields.length) return null;

  return (
    <section className="rounded-lg border bg-card p-4">
      <h3 className="font-semibold">Fill-in fields</h3>
      {fields.length > 0 && (
        <form
          ref={inputForm}
          className="mt-3 grid gap-3 md:grid-cols-2"
          onSubmit={(event) => event.preventDefault()}
        >
          {fields.map((field) => {
            const value = values[field.key];
            const single = typeof value === "string" ? value : "";
            const inputType = field.type === "currency" ? "number" : field.type;
            return (
              <div key={field.key} className="space-y-2">
                <label className={labelClass}>
                  <span>
                    {field.label}
                    {field.required ? " (required)" : ""}
                  </span>
                  {field.type === "multiline" ? (
                    <Textarea
                      value={single}
                      maxLength={4000}
                      required={field.required}
                      onChange={(event) =>
                        onValue(field.key, event.target.value)
                      }
                    />
                  ) : field.type === "multiselect" ? (
                    <select
                      multiple
                      className={selectClass}
                      value={Array.isArray(value) ? value : []}
                      required={field.required}
                      onChange={(event) =>
                        onValue(
                          field.key,
                          Array.from(
                            event.target.selectedOptions,
                            (option) => option.value,
                          ),
                        )
                      }
                    >
                      {field.options?.map((option) => (
                        <option key={option}>{option}</option>
                      ))}
                    </select>
                  ) : field.type === "select" || field.type === "checkbox" ? (
                    <select
                      className={selectClass}
                      value={single}
                      required={field.required}
                      onChange={(event) =>
                        onValue(field.key, event.target.value)
                      }
                    >
                      <option value="">Choose a value</option>
                      {(field.type === "checkbox"
                        ? ["Yes", "No"]
                        : (field.options ?? [])
                      ).map((option) => (
                        <option key={option}>{option}</option>
                      ))}
                    </select>
                  ) : (
                    <Input
                      type={inputType}
                      step={
                        field.type === "currency"
                          ? "0.01"
                          : field.type === "number"
                            ? "any"
                            : undefined
                      }
                      value={single}
                      maxLength={2000}
                      required={field.required}
                      onChange={(event) =>
                        onValue(field.key, event.target.value)
                      }
                    />
                  )}
                </label>
                {canDesign && (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => onInsert(field)}
                    >
                      Insert {field.label}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => onRemove(field)}
                    >
                      Remove {field.label}
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </form>
      )}
      {canDesign && (
        <details className="mt-4">
          <summary className="cursor-pointer font-medium">Add a field</summary>
          <form
            className="mt-3 grid gap-3 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              const options = [
                ...new Set(
                  choices
                    .split("\n")
                    .map((choice) => choice.trim())
                    .filter(Boolean),
                ),
              ];
              if (
                !label.trim() ||
                fields.length >= 30 ||
                (needsChoices &&
                  (!options.length ||
                    options.length > 30 ||
                    options.some((choice) => choice.length > 120)))
              ) {
                setFieldError(
                  "Enter a field name. Choice fields need 1 to 30 choices of up to 120 characters each.",
                );
                return;
              }
              const slug =
                label
                  .trim()
                  .toLowerCase()
                  .replace(/[^a-z0-9]+/g, "_")
                  .replace(/^[^a-z]+|_+$/g, "")
                  .slice(0, 38) || "field";
              let key = slug;
              let suffix = 2;
              while (fields.some((field) => field.key === key)) {
                key = slug + "_" + suffix++;
              }
              onAdd({
                key,
                label: label.trim(),
                type,
                required,
                ...(needsChoices ? { options } : {}),
              });
              setLabel("");
              setChoices("");
              setRequired(false);
              setFieldError("");
            }}
          >
            <label className={labelClass}>
              Field name
              <Input
                value={label}
                required
                maxLength={100}
                onChange={(event) => setLabel(event.target.value)}
              />
            </label>
            <label className={labelClass}>
              Field type
              <select
                value={type}
                className={selectClass}
                onChange={(event) =>
                  setType(event.target.value as LetterFieldType)
                }
              >
                {Object.entries(letterFieldTypes).map(([value, name]) => (
                  <option key={value} value={value}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            {needsChoices && (
              <label className={labelClass}>
                Choices (one per line)
                <Textarea
                  value={choices}
                  required
                  maxLength={3600}
                  onChange={(event) => setChoices(event.target.value)}
                />
              </label>
            )}
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={required}
                onChange={(event) => setRequired(event.target.checked)}
              />{" "}
              Required
            </label>
            <Button type="submit" disabled={fields.length >= 30}>
              Add field to letter
            </Button>
            {fieldError && (
              <p role="alert" className="sm:col-span-2">
                {fieldError}
              </p>
            )}
          </form>
        </details>
      )}
    </section>
  );
}
