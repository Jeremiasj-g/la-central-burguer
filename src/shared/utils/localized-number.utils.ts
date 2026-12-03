export type LocalizedNumberKind = 'money' | 'decimal' | 'integer';

/**
 * Convierte texto escrito por personas a número sin perder el separador decimal.
 * - money: 26.000,50 / 26,50 / 26.50 / 0.9
 * - decimal: 0,9 / 0.9 / 64,64 / 64.64 (hasta la precisión indicada)
 * - integer: cantidades, orden y contadores enteros
 *
 * `undefined` significa campo vacío/transitorio; `null` es texto inválido.
 */
export function parseLocalizedNumber(
  text: string,
  kind: LocalizedNumberKind = 'decimal',
  maxDecimals = kind === 'money' ? 2 : kind === 'integer' ? 0 : 4,
): number | undefined | null {
  const cleaned = text.trim().replace(/[\s\u00a0\u202f]/g, '').replace(/^\$/, '');
  if (!cleaned || cleaned === '-' || cleaned === ',' || cleaned === '.' || cleaned === '-,' || cleaned === '-.') return undefined;
  if (!/^-?[\d.,]+$/.test(cleaned)) return null;

  if (kind === 'integer') {
    if (!/^-?\d+$/.test(cleaned)) return null;
    const value = Number(cleaned);
    return Number.isSafeInteger(value) ? value : null;
  }

  const negative = cleaned.startsWith('-');
  const unsigned = negative ? cleaned.slice(1) : cleaned;
  const comma = unsigned.lastIndexOf(',');
  const dot = unsigned.lastIndexOf('.');
  let normalized = unsigned;

  if (comma !== -1 && dot !== -1) {
    // El último separador es decimal; los anteriores sólo pueden ser miles.
    const decimalSeparator = comma > dot ? ',' : '.';
    const thousandsSeparator = decimalSeparator === ',' ? '.' : ',';
    const parts = unsigned.split(decimalSeparator);
    if (parts.length !== 2) return null;
    const thousands = thousandsSeparator === '.' ? /\./g : /,/g;
    const intPart = parts[0];
    if (intPart.includes(thousandsSeparator) && !new RegExp('^\\d{1,3}(\\' + thousandsSeparator + '\\d{3})+$').test(intPart)) return null;
    normalized = intPart.replace(thousands, '') + '.' + parts[1];
  } else if (comma !== -1) {
    if (unsigned.indexOf(',') !== comma) return null;
    normalized = unsigned.replace(',', '.');
  } else if (dot !== -1) {
    if (kind === 'money' && /^\d{1,3}(\.\d{3})+$/.test(unsigned) && !unsigned.startsWith('0.')) {
      normalized = unsigned.replace(/\./g, '');
    } else if (unsigned.indexOf('.') !== dot) {
      // Para dinero, varios puntos sólo son válidos si son separadores de miles.
      return null;
    }
  }

  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized)) return null;
  const decimalDigits = normalized.split('.')[1]?.length ?? 0;
  if (decimalDigits > maxDecimals) return null;
  const value = Number((negative ? '-' : '') + normalized);
  return Number.isFinite(value) ? value : null;
}

export function displayLocalizedNumber(
  value: number | null | undefined,
  kind: LocalizedNumberKind = 'decimal',
  zeroAsEmpty = true,
  liveMoneyFormat = false,
): string {
  if (value === null || value === undefined || !Number.isFinite(value) || (zeroAsEmpty && value === 0)) return '';
  if (kind === 'money') return liveMoneyFormat ? formatMoneyInput(value) : new Intl.NumberFormat('es-AR', {
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(value);
  if (kind === 'integer') return String(value);
  return String(value).replace('.', ',');
}

export function formatMoneyInput(value: number): string {
  return '$' + new Intl.NumberFormat('es-AR', {
    useGrouping: true, minimumFractionDigits: 2, maximumFractionDigits: 2,
  }).format(value);
}

function digitPosition(text: string, digits: number): number {
  if (digits <= 0) return text.startsWith('$-') ? 2 : 1;
  let seen = 0;
  for (let i = 0; i < text.length; i++) {
    if (/\d/.test(text[i]) && ++seen === digits) return i + 1;
  }
  return text.length;
}

/** Reformat an edit without treating generated thousands/decimal marks as user input. */
export function editMoneyInput(previous: string, raw: string, caret: number, inputType = ''):
  { text: string; caret: number; value: number | undefined } | null {
  const clean = raw.replace(/[\s\u00a0\u202f]/g, '').replace(/^\$/, '');
  if (!clean || clean === '-') return { text: clean, caret: clean.length, value: undefined };
  if (!/^-?[\d.,]+$/.test(clean) || raw.length > 40) return null;
  const oldComma = previous.indexOf(',');
  let prefix = 0;
  while (prefix < previous.length && prefix < raw.length && previous[prefix] === raw[prefix]) prefix++;
  let suffix = 0;
  while (suffix < previous.length - prefix && suffix < raw.length - prefix &&
    previous[previous.length - 1 - suffix] === raw[raw.length - 1 - suffix]) suffix++;
  const inserted = raw.slice(prefix, raw.length - suffix);
  const removed = previous.slice(prefix, previous.length - suffix);
  // A typed decimal separator at the end of the integer moves into the cents.
  if (oldComma >= 0 && prefix === oldComma && !removed && /^[.,]$/.test(inserted)) {
    const value = parseLocalizedNumber(previous, 'money');
    if (typeof value === 'number') return {text:previous,caret:oldComma+1,value};
  }
  // Treat a complete replacement/paste as a localized amount, not a masked edit.
  if (inputType === 'insertFromPaste' || oldComma < 0 || (prefix <= 1 && suffix === 0)) {
    const parsed = parseLocalizedNumber(raw, 'money');
    if (typeof parsed !== 'number') {
      if (/^-?[.,]$/.test(clean)) return {text:'$0,00',caret:3,value:0};
      return null;
    }
    const text = formatMoneyInput(parsed);
    const decimal = /[.,]$/.test(clean) || (/[.,]\d{1,2}$/.test(clean));
    return {text,caret:decimal ? Math.min(text.length,text.indexOf(',')+1+(clean.match(/[.,](\d*)$/)?.[1].length ?? 0)) : text.indexOf(','),value:parsed};
  }
  const comma = raw.lastIndexOf(',');
  if (comma < 0) {
    const parsed = parseLocalizedNumber(raw, 'money');
    if (typeof parsed !== 'number') return null;
    const text = formatMoneyInput(parsed);
    return {text,caret:text.indexOf(','),value:parsed};
  }
  let integer = raw.slice(0,comma).replace(/[^\d-]/g,'');
  let fraction = raw.slice(comma+1).replace(/\D/g,'').slice(0,2);
  let integerDigits = raw.slice(0,Math.min(caret,comma)).replace(/\D/g,'').length;
  // Backspacing a generated thousands point should delete the previous digit.
  if (!inserted && removed === '.' && inputType === 'deleteContentBackward' && integerDigits > 0) {
    const sign = integer.startsWith('-') ? '-' : '';
    const digits = integer.replace('-','');
    integer = sign + digits.slice(0,integerDigits-1) + digits.slice(integerDigits);
    integerDigits--;
  }
  if (!integer.replace(/\D/g,'') && !/[1-9]/.test(fraction)) return {text:'',caret:0,value:undefined};
  const parsed = Number((integer || '0') + '.' + fraction.padEnd(2,'0'));
  if (!Number.isFinite(parsed) || !Number.isSafeInteger(Math.round(parsed*100))) return null;
  const text = formatMoneyInput(parsed);
  const nextComma = text.indexOf(',');
  const oldIntegerDigits=integer.replace(/\D/g,'').length;
  const newIntegerDigits=text.slice(0,nextComma).replace(/\D/g,'').length;
  const nextCaret = caret > comma ? Math.min(text.length,nextComma+1+raw.slice(comma+1,caret).replace(/\D/g,'').length)
    : digitPosition(text,Math.max(0,integerDigits-Math.max(0,oldIntegerDigits-newIntegerDigits)));
  return {text,caret:nextCaret,value:parsed};
}
