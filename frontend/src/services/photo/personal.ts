/** Personal details among the words read from a photo. Says only which kinds are there, never repeats them. */
export type Personal = 'phone' | 'email' | 'card' | 'plate' | 'number';

const PLATE = /\b(?:BA|KO|SA|JA|NA|GA|DHA|LU|BHE|RA|KA|SE|MA|ME|PRADESH|PROVINCE)\s?\d{1,2}[\s-]*[A-Z]{1,3}\s?\d{3,4}\b/i;

function validCard(digits: string): boolean {
  let sum = 0;
  [...digits].reverse().forEach((d, i) => {
    const n = Number(d) * (i % 2 ? 2 : 1);
    sum += n > 9 ? n - 9 : n;
  });
  return sum % 10 === 0;
}

export function personalIn(lines: string[]): Personal[] {
  const found = new Set<Personal>();
  for (const line of lines) {
    if (/[\w.+-]+@[\w-]+\.[a-z]{2,}/i.test(line)) found.add('email');
    if (PLATE.test(line)) found.add('plate');
    for (const [match] of line.matchAll(/\+?\d(?:[\s-]?\d){6,18}/g)) {
      const digits = match.replace(/\D/g, '');
      if (digits.length >= 15 && digits.length <= 16 && validCard(digits)) found.add('card');
      else if (/^(?:977)?9[678]\d{8}$/.test(digits) || /^(?:977)?0?1[4-7]\d{6}$/.test(digits)) found.add('phone');
      else if (digits.length >= 9) found.add('number');
    }
  }
  return [...found];
}
