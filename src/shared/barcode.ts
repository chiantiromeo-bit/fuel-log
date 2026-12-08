// Barcode helpers: GS1 check digit validation and the UPC-A <-> EAN-13 forms to try on lookup.

export function validCheckDigit(code: string) {
  if (!/^\d{8}$|^\d{12,14}$/.test(code)) return false;
  const digits = code.split('').map(Number);
  const check = digits.pop()!;
  let sum = 0;
  // From the right (excluding the check digit), weights alternate 3,1,3,1…
  digits.reverse().forEach((d, i) => (sum += d * (i % 2 === 0 ? 3 : 1)));
  return (10 - (sum % 10)) % 10 === check;
}

/** UPC-E (8 digits, starting with 0 or 1) expanded to UPC-A (12 digits). */
export function upcEtoA(e: string) {
  if (!/^[01]\d{7}$/.test(e)) return null;
  const [ns, d1, d2, d3, d4, d5, d6, check] = e.split('');
  let body: string;
  if ('012'.includes(d6)) body = d1 + d2 + d6 + '0000' + d3 + d4 + d5;
  else if (d6 === '3') body = d1 + d2 + d3 + '00000' + d4 + d5;
  else if (d6 === '4') body = d1 + d2 + d3 + d4 + '00000' + d5;
  else body = d1 + d2 + d3 + d4 + d5 + '0000' + d6;
  return ns + body + check;
}

/** All equivalent spellings of a code (12-digit UPC-A, 13-digit EAN-13 with leading 0, …). */
export function barcodeVariants(raw: string) {
  const code = raw.replace(/\D/g, '');
  const out = new Set<string>([code]);
  const upcA = code.length === 8 ? upcEtoA(code) : null;
  for (const c of [code, upcA].filter(Boolean) as string[]) {
    out.add(c);
    if (c.length === 12) out.add('0' + c);
    if (c.length === 13 && c.startsWith('0')) out.add(c.slice(1));
    if (c.length === 14 && c.startsWith('0')) { out.add(c.slice(1)); out.add(c.slice(2)); }
  }
  return [...out];
}
