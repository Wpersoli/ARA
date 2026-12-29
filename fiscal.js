export function validDocument(value) {
  const s = String(value || '').toUpperCase().replace(/[.\/-]/g, '').trim();
  if (/^\d{11}$/.test(s)) {
    if (/^(\d)\1{10}$/.test(s)) return null;
    const digit = length => {
      const sum = [...s.slice(0, length)].reduce((n, c, i) => n + Number(c) * (length + 1 - i), 0);
      const r = (sum * 10) % 11;
      return r === 10 ? 0 : r;
    };
    return digit(9) === Number(s[9]) && digit(10) === Number(s[10]) ? s : null;
  }
  if (!/^[A-Z0-9]{12}\d{2}$/.test(s) || /^(\d)\1{13}$/.test(s)) return null;
  const digit = (length, weights) => {
    const sum = [...s.slice(0, length)].reduce((n, c, i) => n + (c.charCodeAt(0) - 48) * weights[i], 0);
    const r = sum % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return digit(12, [5,4,3,2,9,8,7,6,5,4,3,2]) === Number(s[12]) &&
    digit(13, [6,5,4,3,2,9,8,7,6,5,4,3,2]) === Number(s[13]) ? s : null;
}
export function fiscalProfile(input, requireAddress = true) {
  const document = validDocument(input.document);
  const fields = Object.fromEntries(['legalName','postalCode','street','number','district','city','state'].map(k => [k,String(input[k] || '').trim().slice(0,200)]));
  fields.postalCode = fields.postalCode.replace(/\D/g,'');
  fields.state = fields.state.toUpperCase();
  if (!document || !fields.legalName) return null;
  if (requireAddress && (!Object.values(fields).every(Boolean) || !/^\d{8}$/.test(fields.postalCode) || !/^(AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)$/.test(fields.state))) return null;
  return { document, ...fields };
}

