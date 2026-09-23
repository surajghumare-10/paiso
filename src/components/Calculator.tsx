"use client";

import { useState } from "react";

interface CalculatorProps {
  value: string;
  onChange: (value: string) => void;
}

export default function Calculator({ value, onChange }: CalculatorProps) {
  const [expression, setExpression] = useState("");
  const [showCalc, setShowCalc] = useState(false);

  function handleButton(btn: string) {
    if (btn === "C") {
      setExpression("");
      onChange("");
    } else if (btn === "⌫") {
      const next = expression.slice(0, -1);
      setExpression(next);
      try {
        const result = Function('"use strict"; return (' + next + ')')();
        if (typeof result === "number" && !isNaN(result)) {
          onChange(result.toFixed(2));
        }
      } catch {
        // partial expression, don't update
      }
    } else if (btn === "=") {
      try {
        const result = Function('"use strict"; return (' + expression + ')')();
        if (typeof result === "number" && !isNaN(result)) {
          const rounded = Math.round(result * 100) / 100;
          setExpression(String(rounded));
          onChange(rounded.toFixed(2));
        }
      } catch {
        // invalid expression
      }
    } else {
      const next = expression + btn;
      setExpression(next);
      try {
        const result = Function('"use strict"; return (' + next + ')')();
        if (typeof result === "number" && !isNaN(result)) {
          onChange(result.toFixed(2));
        }
      } catch {
        // partial expression
      }
    }
  }

  const buttons = [
    "7", "8", "9", "÷",
    "4", "5", "6", "×",
    "1", "2", "3", "+",
    ".", "0", "C", "−",
  ];

  return (
    <div>
      <button
        type="button"
        onClick={() => setShowCalc(!showCalc)}
        className="text-xs text-indigo-600 hover:text-indigo-700 font-medium"
      >
        {showCalc ? "Hide calculator" : "Use calculator"}
      </button>

      {showCalc && (
        <div className="mt-2 bg-gray-50 rounded-lg p-3 border border-gray-200">
          <div className="bg-white rounded px-3 py-2 text-right text-lg font-mono mb-2 border min-h-[36px]">
            {expression || "0"}
          </div>
          <div className="grid grid-cols-4 gap-1">
            {buttons.map((btn) => (
              <button
                key={btn}
                type="button"
                onClick={() => {
                  const mapped =
                    btn === "÷" ? "/" : btn === "×" ? "*" : btn === "−" ? "-" : btn;
                  handleButton(mapped);
                }}
                className={`py-2 rounded text-sm font-medium transition-colors ${
                  btn === "C"
                    ? "bg-red-100 text-red-700 hover:bg-red-200"
                    : btn === "⌫"
                    ? "bg-orange-100 text-orange-700 hover:bg-orange-200"
                    : ["+", "−", "×", "÷"].includes(btn)
                    ? "bg-indigo-100 text-indigo-700 hover:bg-indigo-200"
                    : "bg-white border border-gray-200 text-gray-700 hover:bg-gray-100"
                }`}
              >
                {btn}
              </button>
            ))}
            <button
              type="button"
              onClick={() => handleButton("⌫")}
              className="py-2 rounded text-sm font-medium bg-orange-100 text-orange-700 hover:bg-orange-200 col-span-2"
            >
              ⌫
            </button>
            <button
              type="button"
              onClick={() => handleButton("=")}
              className="py-2 rounded text-sm font-medium bg-indigo-600 text-white hover:bg-indigo-700 col-span-2"
            >
              =
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
