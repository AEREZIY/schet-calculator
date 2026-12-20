import test from "node:test";
import assert from "node:assert/strict";
import { formatEntry, formatNumber, initialState, MAX_DIGITS, reduce } from "../src/engine.js";

const NBSP = "\u00a0";

function press(keys, state = initialState()) {
  for (const key of keys.trim().split(/\s+/)) {
    if (/^[0-9]$/.test(key)) state = reduce(state, { type: "digit", value: key });
    else if (key === "." || key === ",") state = reduce(state, { type: "decimal" });
    else if (["+", "−", "×", "÷"].includes(key)) state = reduce(state, { type: "operator", operator: key });
    else if (key === "=") state = reduce(state, { type: "equals" });
    else if (key === "%") state = reduce(state, { type: "percent" });
    else if (key === "±") state = reduce(state, { type: "sign" });
    else if (key === "AC") state = reduce(state, { type: "clear" });
    else if (key === "←") state = reduce(state, { type: "backspace" });
    else throw new Error(`Unknown key: ${key}`);
  }
  return state;
}

function text(state) {
  return state.error ? "Ошибка" : formatEntry(state.current);
}

test("starts with zero", () => {
  const state = initialState();
  assert.equal(text(state), "0");
  assert.equal(state.expression, "");
  assert.equal(state.error, false);
});

test("enters digits and ignores leading zeros", () => {
  assert.equal(press("0 0 5").current, "5");
  assert.equal(press("1 2 3").current, "123");
});

test("limits the number of typed digits", () => {
  const state = press("1 2 3 4 5 6 7 8 9 0 1 2 3 4");
  assert.equal(state.current, "123456789012");
  assert.equal(state.current.length, MAX_DIGITS);
  assert.equal(text(state), `123${NBSP}456${NBSP}789${NBSP}012`);
});

test("groups thousands with spaces", () => {
  assert.equal(text(press("1 2 3 4 5 6 7")), `1${NBSP}234${NBSP}567`);
});

test("enters decimals and keeps typed trailing digits", () => {
  assert.equal(text(press("1 . 5")), "1,5");
  assert.equal(text(press("1 . 5 0")), "1,50");
  assert.equal(text(press("1 . 5 . 2")), "1,52");
  assert.equal(text(press(". 5")), "0,5");
  assert.equal(text(press("1 .")), "1,");
});

test("toggles the sign without losing typed decimals", () => {
  assert.equal(press("5 ±").current, "-5");
  assert.equal(press("5 ± ±").current, "5");
  assert.equal(press("0 ±").current, "0");
  assert.equal(text(press("1 . ±")), "-1,");
  assert.equal(text(press("1 . 5 0 ±")), "-1,50");
});

test("backspace removes the last character", () => {
  assert.equal(press("1 2 3 ←").current, "12");
  assert.equal(press("5 ←").current, "0");
  assert.equal(press("←").current, "0");
  assert.equal(press("5 ± ←").current, "0");
  assert.equal(text(press("1 . 5 ←")), "1,");
  assert.equal(text(press("1 . ←")), "1");
});

test("calculates the four operations and rounds float noise", () => {
  const sum = press("2 + 3 =");
  assert.equal(sum.current, "5");
  assert.equal(sum.expression, "2 + 3 =");

  const decimals = press("0 . 1 + 0 . 2 =");
  assert.equal(decimals.current, "0.3");
  assert.equal(text(decimals), "0,3");
  assert.equal(decimals.expression, "0,1 + 0,2 =");

  assert.equal(press("9 × 9 =").current, "81");
  assert.equal(press("8 ÷ 2 =").current, "4");
  assert.equal(press("5 − 8 =").current, "-3");
  assert.equal(press("1 2 . 5 × 4 =").current, "50");
});

test("shows the full expression for chained operations", () => {
  const chained = press("2 + 3 ×");
  assert.equal(chained.current, "5");
  assert.equal(chained.expression, "2 + 3 ×");
  assert.equal(chained.operator, "×");

  const result = press("4 =", chained);
  assert.equal(result.current, "20");
  assert.equal(result.expression, "2 + 3 × 4 =");

  const longer = press("1 0 0 − 2 5 + 5 =");
  assert.equal(longer.current, "80");
  assert.equal(longer.expression, "100 − 25 + 5 =");
});

test("replaces a pending operator instead of calculating twice", () => {
  const state = press("5 + × 2 =");
  assert.equal(state.expression, "5 × 2 =");
  assert.equal(state.current, "10");
});

test("equals right after an operator uses the displayed value", () => {
  const simple = press("5 + =");
  assert.equal(simple.current, "10");
  assert.equal(simple.expression, "5 + 5 =");

  const chained = press("2 + 3 + =");
  assert.equal(chained.current, "10");
  assert.equal(chained.expression, "2 + 3 + 5 =");
});

test("repeated equals repeats the last operation", () => {
  const first = press("5 + 3 =");
  assert.equal(first.current, "8");
  assert.equal(first.expression, "5 + 3 =");

  const second = press("=", first);
  assert.equal(second.current, "11");
  assert.equal(second.expression, "8 + 3 =");

  const third = press("=", second);
  assert.equal(third.current, "14");
  assert.equal(third.expression, "11 + 3 =");

  assert.equal(press("1 0 − 2 = =").current, "6");
});

test("typing after equals starts fresh and operators continue from the result", () => {
  const typed = press("5 + 3 = 7");
  assert.equal(typed.current, "7");
  assert.equal(typed.expression, "");

  const continued = press("5 + 3 = + 2 =");
  assert.equal(continued.current, "10");
  assert.equal(continued.expression, "8 + 2 =");
});

test("sign after an operator starts a negative second operand", () => {
  const afterSign = press("5 + ±");
  assert.equal(afterSign.current, "-0");
  assert.equal(afterSign.waiting, false);

  const result = press("5 + ± 3 =");
  assert.equal(result.current, "2");
  assert.equal(result.expression, "5 + -3 =");

  assert.equal(press("5 + ± =").current, "5");
  assert.equal(press("1 0 − ± 4 =").current, "14");
  assert.equal(press("5 × ± 2 =").current, "-10");
  assert.equal(text(press("5 ÷ ± 2 =")), "-2,5");
});

test("sign after equals negates the result", () => {
  const negated = press("5 + 3 = ±");
  assert.equal(negated.current, "-8");
  assert.equal(press("±", negated).current, "8");

  const continued = press("5 + 3 = ± + 2 =");
  assert.equal(continued.current, "-6");
  assert.equal(continued.expression, "-8 + 2 =");
});

test("percent is contextual for addition, subtraction, multiplication and division", () => {
  const add = press("2 0 0 + 1 0 %");
  assert.equal(add.current, "20");
  const addResult = press("=", add);
  assert.equal(addResult.current, "220");
  assert.equal(addResult.expression, "200 + 20 =");

  assert.equal(press("2 0 0 − 1 0 % =").current, "180");
  assert.equal(press("2 0 0 × 1 0 % =").current, "20");
  assert.equal(press("2 0 0 ÷ 1 0 % =").current, "2000");
  assert.equal(press("5 0 %").current, "0.5");
  assert.equal(press("5 0 %").expression, "");
});

test("percent chains into further operations", () => {
  const state = press("2 0 0 + 1 0 % + 5 =");
  assert.equal(state.current, "225");
  assert.equal(state.expression, "200 + 20 + 5 =");
});

test("percent after equals transforms the result and the next digit starts fresh", () => {
  const percent = press("5 0 + 5 0 = %");
  assert.equal(percent.current, "1");

  const typed = press("7", percent);
  assert.equal(typed.current, "7");
  assert.equal(typed.expression, "");
});

test("division by zero shows an error and recovers", () => {
  const error = press("1 ÷ 0 =");
  assert.equal(error.error, true);
  assert.equal(text(error), "Ошибка");
  assert.equal(error.expression, "На ноль делить нельзя");
  assert.equal(error.stored, null);
  assert.equal(error.operator, null);

  assert.equal(press("=", error).error, true);

  const recovered = press("5", error);
  assert.equal(recovered.error, false);
  assert.equal(recovered.expression, "");
  assert.equal(recovered.current, "5");
  assert.equal(press("+ 2 =", recovered).current, "7");

  const operator = press("+", error);
  assert.equal(operator.error, false);
  assert.equal(operator.stored, 0);
  assert.equal(operator.expression, "0 +");

  const erased = press("←", error);
  assert.equal(erased.error, false);
  assert.equal(erased.current, "0");
  assert.equal(erased.expression, "");
});

test("division by zero in the middle of a chain shows an error", () => {
  const error = press("5 + 1 ÷ 0 =");
  assert.equal(error.error, true);
  assert.equal(error.expression, "На ноль делить нельзя");
});

test("ignored keys keep the state and the animation revision", () => {
  const typed = press("5 +");
  const ignoredBackspace = press("←", typed);
  assert.equal(ignoredBackspace, typed);

  const calculated = press("5 + 3 =");
  assert.equal(press("←", calculated), calculated);
  assert.equal(press("=", initialState()).revision, 0);
  assert.equal(press("=", initialState()).current, "0");

  const decimal = press("1 .");
  const repeatedDecimal = press(".", decimal);
  assert.equal(repeatedDecimal, decimal);
  assert.equal(press("1", decimal).revision, decimal.revision + 1);
});

test("clear resets the calculator", () => {
  const cleared = press("5 + 3 AC");
  assert.equal(cleared.current, "0");
  assert.equal(cleared.expression, "");
  assert.equal(cleared.stored, null);
  assert.equal(cleared.operator, null);
  assert.equal(cleared.error, false);
  assert.equal(cleared.lastOperation, null);
});

test("formats numbers with grouping, comma decimals and exponent fallback", () => {
  assert.equal(formatNumber(1234567.89), `1${NBSP}234${NBSP}567,89`);
  assert.equal(formatNumber(-1234.5), `-1${NBSP}234,5`);
  assert.equal(formatNumber(0.1 + 0.2), "0,3");
  assert.equal(formatNumber(0), "0");
  assert.equal(formatNumber(NaN), "Ошибка");
  assert.equal(formatNumber(Infinity), "Ошибка");
  assert.equal(formatNumber(1e15), "1e+15");
  assert.equal(formatNumber(1e-7), "1e-7");
  assert.equal(formatNumber(-2.5e-7), "-2,5e-7");
  assert.equal(formatNumber(999999999999 * 999999999999), "1e+24");
});

test("formats raw entries without rounding typed digits", () => {
  assert.equal(formatEntry("1.50"), "1,50");
  assert.equal(formatEntry("1."), "1,");
  assert.equal(formatEntry("1.", { keepTrailingDecimal: false }), "1");
  assert.equal(formatEntry("-0."), "-0,");
  assert.equal(formatEntry("123456789012"), `123${NBSP}456${NBSP}789${NBSP}012`);
  assert.equal(formatEntry("1e-7"), "1e-7");
  assert.equal(formatEntry("1.2345678901e+21"), "1,2345678901e+21");
});

test("very large results fall back to readable exponential notation", () => {
  const state = press("9 9 9 9 9 9 9 9 9 9 9 9 × 9 9 9 9 9 9 9 9 9 9 9 9 =");
  assert.equal(state.current, "1e+24");
  assert.equal(text(state), "1e+24");
});

test("typed trailing zero survives the second operand in the expression", () => {
  const state = press("1 + 2 . 5 0 =");
  assert.equal(state.current, "3.5");
  assert.equal(state.expression, "1 + 2,50 =");
});
