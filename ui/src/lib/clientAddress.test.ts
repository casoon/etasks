import { describe, expect, it } from "vitest";
import { splitClientAddress } from "./clientAddress";

describe("splitClientAddress", () => {
  it("reads street, number, postal code and city", () => {
    expect(splitClientAddress("Hauptstraße 5a, 10115 Berlin")).toEqual({
      street: "Hauptstraße", house_number: "5a", postal_code: "10115", city: "Berlin", country: "Deutschland",
    });
  });
  it("keeps extra lines and the country", () => {
    expect(splitClientAddress("c/o Meier\nRingstraße 12\n1010 Wien\nÖsterreich")).toEqual({
      street: "c/o Meier, Ringstraße", house_number: "12", postal_code: "1010", city: "Wien", country: "Österreich",
    });
  });
  it("handles missing parts", () => {
    expect(splitClientAddress("Hauptstraße 5")).toMatchObject({ street: "Hauptstraße", house_number: "5", city: "" });
    expect(splitClientAddress(undefined)).toMatchObject({ street: "", city: "", country: "Deutschland" });
  });
});
