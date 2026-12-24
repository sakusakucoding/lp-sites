"use client";
import { useState } from "react";
import { parseField, type Field, type Value } from "../lib/answers.ts";

const show = (f: Field, v: Value | undefined) => (typeof v === "number" ? String(Number((v / f.scale).toPrecision(10))) : "");

/** 数字の入力。正しい値のときだけ onValue を呼ぶ。空欄は undefined */
export function NumberField({ field, value, onValue, onError }: { field: Field; value: Value | undefined; onValue: (v: number | undefined) => void; onError?: (bad: boolean) => void }) {
  const [text, setText] = useState(() => show(field, value));
  const [touched, setTouched] = useState(false);
  const error = parseField(field, text).error;
  const errorId = `${field.id}-error`;
  return (
    <label className="field">
      <span>{field.label}</span>
      <span className="with-unit">
        <input
          inputMode="decimal" autoComplete="off" value={text} aria-invalid={touched && !!error} aria-describedby={touched && error ? errorId : undefined}
          placeholder={field.empty !== undefined ? show(field, field.empty) : field.optional ? "空欄でも可" : ""}
          onBlur={() => setTouched(true)}
          onChange={(e) => {
            setText(e.target.value);
            const r = parseField(field, e.target.value);
            onError?.(!!r.error);
            if (!r.error) onValue(r.value);
          }}
        />
        <span className="unit">{field.unit}</span>
      </span>
      {touched && error ? <span id={errorId} className="error">{error}</span> : field.help && <span className="sub">{field.help}</span>}
    </label>
  );
}
