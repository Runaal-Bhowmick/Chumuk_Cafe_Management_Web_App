"use client";

import React from "react";
import type { PaymentMethod } from "@/lib/types";

const PAYMENT_OPTIONS: PaymentMethod[] = ["UPI", "Cash", "Both"];

interface PaymentMethodCheckboxesProps {
  value: PaymentMethod;
  onChange: (method: PaymentMethod) => void;
  namePrefix?: string;
}

export function PaymentMethodCheckboxes({
  value,
  onChange,
  namePrefix = "payment",
}: PaymentMethodCheckboxesProps) {
  return (
    <div className="grid grid-cols-3 gap-2.5" role="group" aria-label="Payment Method">
      {PAYMENT_OPTIONS.map((option) => {
        const checked = value === option;
        const inputId = `${namePrefix}-${option.toLowerCase()}`;
        return (
          <label
            key={option}
            htmlFor={inputId}
            className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-bold transition-all select-none ${
              checked
                ? "border-[#590505] bg-[#590505] text-[#FBE5C8] shadow-soft"
                : "border-[#E5D1C1] bg-[#FFF9F2] text-[#2D0A0A] hover:border-[#590505]/40 hover:bg-[#FBEADB]"
            }`}
          >
            <input
              id={inputId}
              type="checkbox"
              checked={checked}
              onChange={() => onChange(option)}
              className="h-4 w-4 accent-[#D4802A] rounded cursor-pointer"
            />
            <span>{option}</span>
          </label>
        );
      })}
    </div>
  );
}
