// @module:billing
import type { UserProfile } from "../stores/configStore";

export const SMALL_BUSINESS_NOTE = "Gemäß § 19 UStG wird keine Umsatzsteuer berechnet.";

/** VAT rate for new positions: none for a Kleinunternehmer, else the profile default. */
export function defaultVatRate(profile: Pick<UserProfile, "small_business" | "default_vat_rate"> | undefined): number {
  return profile?.small_business ? 0 : (profile?.default_vat_rate ?? 19);
}
