import React, { useEffect, useReducer, useState } from "react";
import * as Switch from "@radix-ui/react-switch";
import { formatEntry, initialState, reduce } from "./engine.js";

const KEYS = [
  { label: "AC", action: { type: "clear" }, style: "soft", aria: "Очистить" },
  { label: "+/−", action: { type: "sign" }, style: "soft", aria: "Сменить знак" },
  { label: "%", action: { type: "percent" }, style: "soft", aria: "Процент" },
  { label: "÷", action: { type: "operator", operator: "÷" }, style: "operator", aria: "Разделить" },
  ...[7, 8, 9].map((number) => ({ label: String(number), action: { type: "digit", value: String(number) } })),
  { label: "×", action: { type: "operator", operator: "×" }, style: "operator", aria: "Умножить" },
  ...[4, 5, 6].map((number) => ({ label: String(number), action: { type: "digit", value: String(number) } })),
  { label: "−", action: { type: "operator", operator: "−" }, style: "operator", aria: "Вычесть" },
  ...[1, 2, 3].map((number) => ({ label: String(number), action: { type: "digit", value: String(number) } })),
  { label: "+", action: { type: "operator", operator: "+" }, style: "operator", aria: "Сложить" },
  { label: "0", action: { type: "digit", value: "0" }, style: "zero" },
  { label: ",", action: { type: "decimal" }, aria: "Десятичная запятая" },
  { label: "=", action: { type: "equals" }, style: "equals", aria: "Равно" },
];

const KEYBOARD_OPERATORS = { "+": "+", "-": "−", "*": "×", "/": "÷" };

function readTheme() {
  try {
    const saved = localStorage.getItem("schet-theme-v2");
    if (saved === "dark" || saved === "light") return saved;
  } catch {
    /* Storage can be unavailable in private contexts. */
  }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#171916" : "#f6f4ef");
}

export default function Calculator() {
  const [state, dispatch] = useReducer(reduce, undefined, initialState);
  const [theme, setTheme] = useState(readTheme);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    function onKeyDown(event) {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const { key } = event;
      if (/^[0-9]$/.test(key)) dispatch({ type: "digit", value: key });
      else if (key === "." || key === ",") dispatch({ type: "decimal" });
      else if (key in KEYBOARD_OPERATORS) {
        event.preventDefault();
        dispatch({ type: "operator", operator: KEYBOARD_OPERATORS[key] });
      } else if (key === "Enter" || key === "=") {
        event.preventDefault();
        dispatch({ type: "equals" });
      } else if (key === "Escape") dispatch({ type: "clear" });
      else if (key === "Backspace") dispatch({ type: "backspace" });
      else if (key === "%") dispatch({ type: "percent" });
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  function updateTheme(isDark) {
    const next = isDark ? "dark" : "light";
    setTheme(next);
    try {
      localStorage.setItem("schet-theme-v2", next);
    } catch {
      /* Storage can be unavailable in private contexts. */
    }
  }

  const resultText = state.error ? "Ошибка" : formatEntry(state.current);

  return (
    <main className="stage">
      <div className="ambient ambient-one" aria-hidden="true" /><div className="ambient ambient-two" aria-hidden="true" />
      <header className="topbar">
        <a className="wordmark" href="#" aria-label="Счёт, на главную"><span className="brand-mark">s.</span><span>счёт</span></a>
        <Switch.Root className="theme-toggle inline-flex items-center justify-center" checked={theme === "dark"} onCheckedChange={updateTheme} aria-label="Тёмная тема" title="Сменить тему">
          <Switch.Thumb className="theme-thumb grid place-items-center rounded-full transition-transform duration-200">
            <svg className="sun-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>
            <svg className="moon-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.2 15.3A8.6 8.6 0 0 1 8.7 3.8 8.8 8.8 0 1 0 20.2 15.3Z"/></svg>
          </Switch.Thumb>
        </Switch.Root>
      </header>
      <section className="calculator-wrap" aria-label="Калькулятор">
        <div className="intro"><p className="eyebrow"><span className="status-dot" />ПРОСТО СЧИТАТЬ</p><h1>Ваши числа.<br/><span>Всё сходится.</span></h1><p className="intro-copy">Никакого лишнего. Только то, что нужно.</p></div>
        <div className="calculator">
          <div className={state.error ? "display is-error" : "display"}>
            <div className="display-meta"><span>КАЛЬКУЛЯТОР</span><span className={state.error ? "memory-indicator error-text" : "memory-indicator"}>{state.error ? "ОШИБКА" : "ГОТОВ"}</span></div>
            <div className="expression">{state.expression || "\u00a0"}</div>
            <div className="result-live" aria-live="polite" aria-atomic="true">
              <div className={state.error ? "result error-result" : "result"} key={state.revision} style={{ "--chars": String(resultText.length) }}>{resultText}</div>
            </div>
          </div>
          <div className="keypad" role="group" aria-label="Клавиши калькулятора">
            {KEYS.map((key, index) => {
              const active = key.action.type === "operator" && key.action.operator === state.operator;
              return <button key={`${key.label}-${index}`} className={`key select-none ${key.style ? `key-${key.style}` : ""} ${active ? "is-active" : ""}`} type="button" aria-label={key.aria} onClick={() => dispatch(key.action)}>{key.label}</button>;
            })}
          </div>
          <footer className="calculator-footer"><span>РАБОТАЕТ В ВАШЕМ БРАУЗЕРЕ</span><span className="keyboard-hint"><kbd>↵</kbd> посчитать</span></footer>
        </div>
        <p className="credit"><span>ДЕЛАЙТЕ ДЕЛА</span><span className="credit-line"/><span>СЧИТАЙТЕ ЛЕГКО</span></p>
      </section>
      <footer className="page-footer"><span>© 2026 СЧЁТ</span><span>СДЕЛАНО С ЯСНОСТЬЮ</span></footer>
    </main>
  );
}
