export const MAX_DIGITS = 12;
const MAX_SIGNIFICANT_DIGITS = 11;
const OPERATOR_PATTERN = /[+−×÷]$/;

const integerFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
const numberFormat = new Intl.NumberFormat("ru-RU", { maximumSignificantDigits: MAX_SIGNIFICANT_DIGITS });

export function initialState() {
  return {
    current: "0",
    stored: null,
    operator: null,
    waiting: false,
    justCalculated: false,
    expression: "",
    error: false,
    lastOperation: null,
    revision: 0,
  };
}

function roundResult(value) {
  return Number.parseFloat(value.toPrecision(MAX_SIGNIFICANT_DIGITS));
}

function calculate(first, operator, second) {
  if (operator === "+") return first + second;
  if (operator === "−") return first - second;
  if (operator === "×") return first * second;
  if (operator === "÷") return second === 0 ? NaN : first / second;
  return second;
}

function cleanNumber(value) {
  const rounded = roundResult(value);
  return String(rounded === 0 ? 0 : rounded);
}

function formatFraction(raw, keepTrailingDecimal) {
  if (/e/i.test(raw)) return formatNumber(Number(raw));
  let negative = false;
  let unsigned = raw;
  if (unsigned.startsWith("-")) {
    negative = true;
    unsigned = unsigned.slice(1);
  }
  const [intPart, fracPart] = unsigned.split(".");
  let text = integerFormat.format(Number(intPart));
  if (fracPart !== undefined && (keepTrailingDecimal || fracPart !== "")) text += `,${fracPart}`;
  return negative ? `-${text}` : text;
}

export function formatEntry(raw, { keepTrailingDecimal = true } = {}) {
  if (/e/i.test(raw)) return formatNumber(Number(raw));
  return formatFraction(raw, keepTrailingDecimal);
}

function formatExponential(value) {
  const [mantissa, exponent] = value.toExponential(MAX_SIGNIFICANT_DIGITS - 1).split("e");
  return `${mantissa.replace(/\.?0+$/, "").replace(".", ",")}e${exponent}`;
}

export function formatNumber(value) {
  if (!Number.isFinite(value)) return "Ошибка";
  if (value === 0) return "0";
  const rounded = roundResult(value);
  const magnitude = Math.abs(rounded);
  if (magnitude >= 1e15 || magnitude < 1e-6) return formatExponential(rounded);
  return numberFormat.format(rounded);
}

function bump(state, patch) {
  return { ...state, ...patch, revision: state.revision + 1 };
}

function clearPendingError(state) {
  if (!state.error) return state;
  return { ...state, error: false, expression: "", current: "0", waiting: true };
}

function digitCount(value) {
  return value.replace("-", "").replace(".", "").length;
}

function operandText(value) {
  return formatEntry(value, { keepTrailingDecimal: false });
}

function showError(state) {
  return bump(state, {
    current: "0",
    stored: null,
    operator: null,
    waiting: true,
    justCalculated: false,
    lastOperation: null,
    expression: "На ноль делить нельзя",
    error: true,
  });
}

function inputDigit(state, digit) {
  state = clearPendingError(state);
  if (state.justCalculated && !state.operator) {
    return bump(state, {
      current: digit,
      expression: "",
      waiting: false,
      justCalculated: false,
      lastOperation: null,
    });
  }
  if (state.waiting) return bump(state, { current: digit, waiting: false });
  if (state.current === "0") return bump(state, { current: digit });
  if (state.current === "-0") return bump(state, { current: `-${digit}` });
  if (digitCount(state.current) >= MAX_DIGITS) return state;
  return bump(state, { current: state.current + digit });
}

function inputDecimal(state) {
  state = clearPendingError(state);
  if (state.justCalculated && !state.operator) {
    return bump(state, {
      current: "0.",
      expression: "",
      waiting: false,
      justCalculated: false,
      lastOperation: null,
    });
  }
  if (state.waiting) return bump(state, { current: "0.", waiting: false });
  if (state.current.includes(".")) return state;
  if (digitCount(state.current) >= MAX_DIGITS) return state;
  return bump(state, { current: `${state.current}.` });
}

function toggleSign(state) {
  state = clearPendingError(state);
  if (state.waiting && state.operator && state.stored !== null) {
    return bump(state, { current: "-0", waiting: false, justCalculated: false });
  }
  if (state.current === "0") return state;
  const current = state.current.startsWith("-") ? state.current.slice(1) : `-${state.current}`;
  return bump(state, { current });
}

function inputPercent(state) {
  state = clearPendingError(state);
  const value = Number(state.current);
  let result;
  if (state.operator && state.stored !== null && !state.waiting) {
    result = state.operator === "+" || state.operator === "−" ? (state.stored * value) / 100 : value / 100;
  } else {
    result = value / 100;
  }
  if (!Number.isFinite(result)) return showError(state);
  return bump(state, { current: cleanNumber(result), lastOperation: null });
}

function chooseOperator(state, nextOperator) {
  state = clearPendingError(state);
  if (state.operator && state.waiting) {
    return bump(state, { operator: nextOperator, expression: state.expression.replace(OPERATOR_PATTERN, nextOperator) });
  }
  if (state.operator) {
    const value = Number(state.current);
    const answer = calculate(state.stored, state.operator, value);
    if (!Number.isFinite(answer)) return showError(state);
    const rounded = roundResult(answer);
    return bump(state, {
      current: cleanNumber(answer),
      stored: rounded,
      operator: nextOperator,
      waiting: true,
      justCalculated: false,
      lastOperation: null,
      expression: `${state.expression} ${operandText(state.current)} ${nextOperator}`,
    });
  }
  return bump(state, {
    stored: Number(state.current),
    operator: nextOperator,
    waiting: true,
    justCalculated: false,
    lastOperation: null,
    expression: `${operandText(state.current)} ${nextOperator}`,
  });
}

function equals(state) {
  if (state.error) return state;
  if (state.operator) {
    const second = Number(state.current);
    const answer = calculate(state.stored, state.operator, second);
    if (!Number.isFinite(answer)) return showError(state);
    return bump(state, {
      current: cleanNumber(answer),
      stored: null,
      operator: null,
      waiting: true,
      justCalculated: true,
      lastOperation: { operator: state.operator, operand: second, label: operandText(state.current) },
      expression: `${state.expression} ${operandText(state.current)} =`,
    });
  }
  if (state.justCalculated && state.lastOperation) {
    const left = Number(state.current);
    const { operator, operand, label } = state.lastOperation;
    const answer = calculate(left, operator, operand);
    if (!Number.isFinite(answer)) return showError(state);
    return bump(state, {
      current: cleanNumber(answer),
      waiting: true,
      justCalculated: true,
      expression: `${formatEntry(state.current)} ${operator} ${label} =`,
    });
  }
  return state;
}

function backspace(state) {
  if (state.error) return clearPendingError(bump(state, {}));
  if (state.waiting || state.justCalculated) return state;
  let current = state.current.slice(0, -1);
  if (current === "" || current === "-") current = "0";
  if (current === state.current) return state;
  return bump(state, { current });
}

function clear(state) {
  return { ...initialState(), revision: state.revision + 1 };
}

export function reduce(state, action) {
  switch (action.type) {
    case "digit":
      return inputDigit(state, action.value);
    case "decimal":
      return inputDecimal(state);
    case "operator":
      return chooseOperator(state, action.operator);
    case "equals":
      return equals(state);
    case "sign":
      return toggleSign(state);
    case "percent":
      return inputPercent(state);
    case "backspace":
      return backspace(state);
    case "clear":
      return clear(state);
    default:
      return state;
  }
}
