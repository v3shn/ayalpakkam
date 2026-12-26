export const LANGUAGES = [
  { code: 'en', name: 'English', locale: 'en-IN', voice: 'en' },
  { code: 'ml', name: 'മലയാളം', locale: 'ml-IN', voice: 'ml' },
  { code: 'hi', name: 'हिन्दी', locale: 'hi-IN', voice: 'hi' },
  // Latin digits, to match phone numbers and codes.
  { code: 'bn', name: 'বাংলা', locale: 'bn-IN-u-nu-latn', voice: 'bn' },
];

/** Fills {name} style gaps. An unknown gap is left visible, so mistakes are easy to see. */
export function fill(text, values = {}) {
  return text.replace(/\{(\w+)\}/g, (gap, key) => (values[key] === undefined ? gap : String(values[key])));
}
