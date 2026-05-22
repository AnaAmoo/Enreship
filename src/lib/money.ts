export function formatMinor(minor: number, currency = "USD") {
  return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(minor / 100);
}
