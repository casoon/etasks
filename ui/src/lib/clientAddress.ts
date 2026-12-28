// @module:projects
export interface PostalAddress {
  street: string;
  house_number: string;
  postal_code: string;
  city: string;
  country: string;
}

/**
 * Splits the client address into the PDF fields. Parts are separated by commas or line breaks:
 * „Straße 1, 12345 Ort“, optionally with extra lines before the street and the country at the end.
 */
export function splitClientAddress(address?: string): PostalAddress {
  const parts = (address ?? "").split(/[\n,]+/).map((part) => part.trim()).filter(Boolean);
  const located = parts.findIndex((part) => /^([A-Z]{1,2}-)?\d{4,5}\s+\S/.test(part));
  const cityIndex = located > 0 ? located : 1;
  const streetLine = parts.slice(0, cityIndex).join(", ");
  const cityLine = parts[cityIndex] ?? "";
  const street = streetLine.match(/^(.*?)(?:\s+(\d+[a-zA-Z/-]*))?$/);
  const city = cityLine.match(/^((?:[A-Z]{1,2}-)?\d{4,5})\s+(.+)$/);
  return {
    street: street?.[1]?.trim() ?? streetLine,
    house_number: street?.[2] ?? "",
    postal_code: city?.[1] ?? "",
    city: city?.[2] ?? cityLine,
    country: parts[cityIndex + 1] ?? "Deutschland",
  };
}
