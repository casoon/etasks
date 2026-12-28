// @module:billing
import { command } from '@casoon/origin-client';
import { isTauriAvailable } from './platform';
import type { AppConfig } from '../stores/configStore';

export interface InvoiceItem {
  position: number;
  description: string;
  quantity: number;
  unit: string;
  vat_rate: { percentage: number };
  unit_price: { amount: number };
  total: { amount: number };
  sub_items?: string[];
}

export interface InvoiceRecipient {
  name: string;
  company?: string;
  address: {
    street: string;
    house_number: string;
    postal_code: string;
    city: string;
    country?: string;
  };
  email?: string;
}

export interface InvoiceData {
  metadata: {
    invoice_number?: string;
    invoice_date?: { date: string };
    due_date?: { date: string };
    // Stornorechnung statt der drei Felder oben
    credit_note_number?: string;
    date?: { date: string };
    invoice_reference?: string;
    customer_number?: string;
    performance_period?: string;
    project_reference?: string;
    show_footer?: boolean;
  };
  recipient: InvoiceRecipient;
  salutation?: {
    greeting: string;
    introduction?: string;
  };
  items: InvoiceItem[];
  totals: {
    subtotal: { amount: number };
    vat_breakdown: { rate: { percentage: number }; base: { amount: number }; amount: { amount: number } }[];
    total: { amount: number };
  };
  payment?: {
    due_date: { date: string };
    bank_transfer_note?: string;
  };
}

export async function generateInvoice(
  invoice: InvoiceData,
  config: AppConfig,
  replacePath?: string,
): Promise<string> {
  if (!isTauriAvailable()) {
    throw new Error('Rechnungsgenerierung ist nur in der Desktop-App verfügbar.');
  }
  const result = await command<{ path: string }>('generate_invoice', {
    input: { invoice, profile: config.profile },
    outputDir: config.default_export_dir ?? null,
    replacePath: replacePath ?? null,
  });
  return result.path;
}
