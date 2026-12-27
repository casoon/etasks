use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use tauri::Manager;
use typstgen::{CompileOptions, Config, PdfStandard};

use crate::commands::config::UserProfile;
use crate::commands::fsutil::{free_path, safe_file_name};

/// Input from the frontend — company info comes from the stored UserProfile.
#[derive(Deserialize)]
pub struct GenerateInvoiceInput {
    /// Invoice JSON (items, totals, recipient, metadata, …) as the template reads it. With
    /// `metadata.credit_note_number` it is a cancellation invoice.
    pub invoice: Value,
    pub profile: UserProfile,
}

#[derive(Deserialize)]
pub struct GenerateOfferInput {
    pub offer: Value,
    pub profile: UserProfile,
}

/// Result returned to the frontend
#[derive(Serialize)]
pub struct GeneratedPdf {
    /// Absolute path to the generated PDF
    pub path: String,
}

#[tauri::command]
pub async fn generate_invoice(
    app: tauri::AppHandle,
    input: GenerateInvoiceInput,
    output_dir: Option<String>,
    replace_path: Option<String>,
) -> Result<GeneratedPdf, String> {
    let metadata = &input.invoice["metadata"];
    let file_name = match metadata["credit_note_number"].as_str() {
        Some(number) => pdf_file_name("Stornorechnung", number),
        None => pdf_file_name("Rechnung", metadata["invoice_number"].as_str().unwrap_or("ohne-nummer")),
    };
    let pdf = in_background(move || render_invoice(&input.invoice, &input.profile)).await?;
    save_pdf(&app, output_dir, &file_name, replace_path.as_deref().map(Path::new), &pdf)
}

#[tauri::command]
pub async fn generate_offer(
    app: tauri::AppHandle,
    input: GenerateOfferInput,
    output_dir: Option<String>,
) -> Result<GeneratedPdf, String> {
    let number = input.offer["metadata"]["offer_number"].as_str().unwrap_or("ohne-nummer");
    let file_name = pdf_file_name("Angebot", number);
    let pdf = in_background(move || {
        render(Template::Offer, &input.offer, &input.profile, &CompileOptions::default())
    })
    .await?;
    save_pdf(&app, output_dir, &file_name, None, &pdf)
}

async fn in_background(
    job: impl FnOnce() -> Result<Vec<u8>, String> + Send + 'static,
) -> Result<Vec<u8>, String> {
    tauri::async_runtime::spawn_blocking(job).await.map_err(|e| e.to_string())?
}

fn pdf_file_name(kind: &str, number: &str) -> String {
    safe_file_name(&format!("{kind}-{}.pdf", number.replace(['/', '\\', ' '], "-")))
}

fn save_pdf(
    app: &tauri::AppHandle,
    output_dir: Option<String>,
    file_name: &str,
    replace: Option<&Path>,
    pdf: &[u8],
) -> Result<GeneratedPdf, String> {
    let dir = match output_dir {
        Some(dir) if !dir.trim().is_empty() => PathBuf::from(dir),
        _ => app.path().download_dir().map_err(|e| e.to_string())?,
    };
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let path = free_path(&dir, file_name, replace);
    std::fs::write(&path, pdf).map_err(|e| e.to_string())?;
    Ok(GeneratedPdf { path: path.to_string_lossy().to_string() })
}

/// The Typst package business-templates 0.7.2 (only the files used here). Changed only in
/// `common/footers.typ`: no "Bank:" line without a bank name.
macro_rules! template_files {
    ($($path:literal),* $(,)?) => {
        &[$(($path, include_str!(concat!("../../templates/", $path)))),*]
    };
}
const TEMPLATE_FILES: &[(&str, &str)] = template_files![
    "invoice/default.typ",
    "credit-note/default.typ",
    "offer/default.typ",
    "common/accounting-header.typ",
    "common/accounting-i18n.typ",
    "common/din5008-address.typ",
    "common/epc-qr.typ",
    "common/footers.typ",
    "common/formatting.typ",
    "common/invoice-profile.typ",
    "common/qr.typ",
    "common/styles.typ",
    "common/swiss-qr.typ",
    "common/totals-summary.typ",
    "common/unit-formatter.typ",
    "locale/de.json",
];

#[derive(Clone, Copy)]
enum Template {
    Invoice,
    CreditNote,
    Offer,
}

impl Template {
    /// Folder and function name in the package.
    fn name(self) -> &'static str {
        match self {
            Template::Invoice => "invoice",
            Template::CreditNote => "credit-note",
            Template::Offer => "offer",
        }
    }
}

fn render_invoice(invoice: &Value, profile: &UserProfile) -> Result<Vec<u8>, String> {
    let template = if invoice["metadata"]["credit_note_number"].is_string() {
        Template::CreditNote
    } else {
        Template::Invoice
    };
    let mut options = CompileOptions::default();
    if profile.e_invoice {
        options.zugferd_xml = Some(zugferd_xml(invoice, profile)?.into_bytes());
        options.pdf_standards = vec![PdfStandard::A3b];
        options.creation_timestamp = Some(chrono::Utc::now().timestamp());
    }
    render(template, invoice, profile, &options)
}

fn render(
    template: Template,
    data: &Value,
    profile: &UserProfile,
    options: &CompileOptions,
) -> Result<Vec<u8>, String> {
    let dir = tempfile::tempdir().map_err(|e| e.to_string())?;
    let write = |name: &str, content: &[u8]| -> Result<(), String> {
        let path = dir.path().join(name);
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        std::fs::write(path, content).map_err(|e| e.to_string())
    };
    for (path, content) in TEMPLATE_FILES {
        write(path, content.as_bytes())?;
    }
    write("logo", &logo_bytes(profile.logo.as_deref())?)?;
    write("company.json", company_for_template(profile).to_string().as_bytes())?;
    write("data.json", with_german_quantities(data).to_string().as_bytes())?;
    write("labels.json", labels(profile).to_string().as_bytes())?;
    let name = template.name();
    write(
        "main.typ",
        format!(
            "#import \"{name}/default.typ\": {name}\n\
             #let company = json(\"company.json\") + (logo: read(\"logo\", encoding: none))\n\
             #{name}(data: json(\"data.json\"), company: company, locale: json(\"labels.json\"))\n"
        )
        .as_bytes(),
    )?;
    let config = Config {
        template_paths: vec![],
        download_packages: false,
        ..Config::default()
    };
    typstgen::compile_with_options(&dir.path().join("main.typ"), &config, options)
        .map(|output| output.pdf)
        .map_err(|e| e.to_string())
}

/// 1x1 transparent PNG. Offer and credit note draw a grey "Logo hinzufügen" box when the
/// company has no logo, so an invisible image takes its place.
const BLANK_LOGO_PNG: &[u8] = &[
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44,
    0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f,
    0x15, 0xc4, 0x89, 0x00, 0x00, 0x00, 0x0b, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x60,
    0x00, 0x02, 0x00, 0x00, 0x05, 0x00, 0x01, 0x7a, 0x5e, 0xab, 0x3f, 0x00, 0x00, 0x00, 0x00,
    0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
];

fn logo_bytes(logo: Option<&str>) -> Result<Vec<u8>, String> {
    match logo.map(str::trim).filter(|value| !value.is_empty()) {
        Some(path) => std::fs::read(path).map_err(|_| format!("Logo-Datei nicht gefunden: {path}")),
        None => Ok(BLANK_LOGO_PNG.to_vec()),
    }
}

/// VAT IDs start with a country code ("DE123456789"), German tax numbers with a digit.
fn is_vat_id(tax_id: &str) -> bool {
    tax_id.chars().take(2).filter(char::is_ascii_alphabetic).count() == 2
}

fn small_business_note() -> &'static str {
    "Gemäß § 19 UStG wird keine Umsatzsteuer berechnet."
}

/// Labels that differ from the package's German ones.
fn labels(profile: &UserProfile) -> Value {
    let mut labels = json!({
        "invoice": { "retention_of_title": "" },
        "credit_note": {
            "title": "Stornorechnung",
            "credit_note_number": "Storno-Nr.",
            "note": "Mit dieser Stornorechnung ist die genannte Rechnung vollständig aufgehoben.",
        },
    });
    // The footer always prints `vat_id` with this label.
    if !is_vat_id(profile.tax_id.trim()) {
        labels["invoice"]["vat_id"] = json!("Steuernummer");
    }
    labels
}

fn company(p: &UserProfile) -> Value {
    let text = |value: &Option<String>| value.as_deref().map(str::trim).filter(|v| !v.is_empty()).map(str::to_string);
    let owner = format!("{} {}", p.first_name, p.last_name).trim().to_string();
    json!({
        "name": p.company,
        "language": "de",
        "address": {
            "street": p.street,
            "postal_code": p.zip,
            "city": p.city,
            "country": p.country,
        },
        "contact": {
            "name": owner,
            "phone": text(&p.phone),
            "email": p.email,
            "website": text(&p.website),
        },
        "business_owner": owner,
        "bank_account": {
            "bank_name": text(&p.bank_name).unwrap_or_default(),
            "account_holder": owner,
            "iban": p.iban,
            "bic": text(&p.bic),
        },
        "default_terms": {
            "vat_exempt": p.small_business,
            "vat_note": small_business_note(),
        },
    })
}

fn company_for_template(profile: &UserProfile) -> Value {
    let mut company = company(profile);
    company["vat_id"] = json!(profile.tax_id.trim());
    company
}

/// Structured invoice data (EN 16931) for the PDF attachment.
fn zugferd_xml(invoice: &Value, profile: &UserProfile) -> Result<String, String> {
    let mut company = company(profile);
    let tax_id = profile.tax_id.trim();
    company[if is_vat_id(tax_id) { "vat_id" } else { "tax_id" }] = json!(tax_id);
    let mut invoice = invoice.clone();
    if profile.small_business {
        for item in invoice["items"].as_array_mut().into_iter().flatten() {
            if item["vat_rate"]["percentage"].as_f64() == Some(0.0) {
                item["vat_rate"]["code"] = json!("Exempt");
                item["vat_rate"]["exemption_reason"] = json!(small_business_note());
            }
        }
    }
    // Without VAT the printed table has no VAT rows; the XML derives its own from the items.
    if invoice["totals"]["vat_breakdown"].as_array().is_some_and(Vec::is_empty) {
        if let Some(totals) = invoice["totals"].as_object_mut() {
            totals.remove("vat_breakdown");
        }
    }
    typstgen::zugferd::xml_from_docgen(&invoice.to_string(), &company.to_string())
        .map_err(|e| format!("Die Angaben reichen nicht für eine E-Rechnung: {e}"))
}

/// The template prints the quantity as it is, so 0.25 becomes "0,25".
fn with_german_quantities(data: &Value) -> Value {
    let mut data = data.clone();
    for item in data["items"].as_array_mut().into_iter().flatten() {
        if let Some(quantity) = item["quantity"].as_f64().filter(|q| q.fract() != 0.0) {
            item["quantity"] = json!(quantity.to_string().replace('.', ","));
        }
    }
    data
}

#[cfg(test)]
mod tests {
    use super::*;

    fn test_profile() -> UserProfile {
        UserProfile {
            first_name: "Anna".into(),
            last_name: "Testfrau".into(),
            email: "anna@testfrau.example".into(),
            phone: Some("+49 30 123456".into()),
            company: "Testfrau Studio".into(),
            street: "Teststraße 7".into(),
            zip: "10115".into(),
            city: "Berlin".into(),
            tax_id: "DE999888777".into(),
            iban: "DE02 1203 0000 0000 2020 51".into(),
            bank_name: Some("Testbank".into()),
            bic: Some("BYLADEM1001".into()),
            ..UserProfile::default()
        }
    }

    fn pdf_dir() -> Option<std::path::PathBuf> {
        std::env::var("ETASKS_TEST_PDF_DIR").ok().map(std::path::PathBuf::from)
    }

    fn sample_invoice() -> Value {
        json!({
            "metadata": {
                "invoice_number": "RE-001",
                "invoice_date": { "date": "2026-11-12" },
                "due_date": { "date": "2026-11-26" },
                "customer_number": "K-1",
                "performance_period": "01.–12.11.2026"
            },
            "recipient": {
                "name": "Erika Beispiel",
                "company": "Beispiel GmbH",
                "address": {
                    "street": "Hauptstraße",
                    "house_number": "5",
                    "postal_code": "10115",
                    "city": "Berlin",
                    "country": "Deutschland"
                }
            },
            "salutation": { "greeting": "Hallo Erika," },
            "items": [
                {
                    "position": 1,
                    "description": "Beratung",
                    "quantity": 0.25,
                    "unit": "Stunde",
                    "vat_rate": { "percentage": 19 },
                    "unit_price": { "amount": 95.5 },
                    "total": { "amount": 23.88 }
                },
                {
                    "position": 2,
                    "description": "Buch",
                    "quantity": 1,
                    "unit": "Stück",
                    "vat_rate": { "percentage": 7 },
                    "unit_price": { "amount": 20 },
                    "total": { "amount": 20 }
                }
            ],
            "totals": {
                "subtotal": { "amount": 43.88 },
                "vat_breakdown": [
                    { "rate": { "percentage": 19 }, "base": { "amount": 23.88 }, "amount": { "amount": 4.54 } },
                    { "rate": { "percentage": 7 }, "base": { "amount": 20 }, "amount": { "amount": 1.4 } }
                ],
                "total": { "amount": 49.82 }
            },
            "payment": { "due_date": { "date": "2026-11-26" }, "bank_transfer_note": "RE-001" }
        })
    }

    #[test]
    fn renders_invoice_pdf_with_vat_rate_objects() {
        let pdf = render_invoice(&sample_invoice(), &test_profile()).expect("invoice PDF");
        assert!(pdf.starts_with(b"%PDF"));
        if let Some(dir) = pdf_dir() {
            std::fs::write(dir.join("invoice.pdf"), &pdf).unwrap();
        }
    }

    #[test]
    fn decimal_vat_rates_render() {
        let mut invoice = sample_invoice();
        invoice["items"][1]["vat_rate"]["percentage"] = json!(7.5);
        invoice["totals"]["vat_breakdown"][1]["rate"]["percentage"] = json!(7.5);
        assert!(render_invoice(&invoice, &test_profile()).is_ok());
    }

    #[test]
    fn renders_offer_pdf_with_totals_block() {
        let offer = json!({
            "metadata": {
                "offer_number": "ANG-2026-001",
                "offer_date": { "date": "2026-11-12" },
                "valid_until": { "date": "2026-12-12" },
                "show_footer": true
            },
            "recipient": {
                "name": "Erika Beispiel",
                "company": "Beispiel GmbH",
                "address": {
                    "street": "Hauptstraße",
                    "house_number": "5",
                    "postal_code": "10115",
                    "city": "Berlin",
                    "country": "Deutschland"
                }
            },
            "salutation": { "greeting": "Hallo Erika," },
            "items": [{
                "position": 1,
                "title": "Konzept",
                "description": "",
                "quantity": 2,
                "unit": "Stunden",
                "unit_price": { "amount": "95.50", "currency": "EUR" },
                "total": { "amount": "191.00", "currency": "EUR" }
            }],
            "totals": {
                "subtotal": { "amount": "191.00", "currency": "EUR" },
                "vat_breakdown": [{
                    "rate": { "percentage": 19 },
                    "base": { "amount": "191.00", "currency": "EUR" },
                    "amount": { "amount": "36.29", "currency": "EUR" }
                }],
                "total": { "amount": "227.29", "currency": "EUR" }
            },
            "terms": { "validity": "Dieses Angebot ist gültig bis 12.12.2026" }
        });
        let pdf = render(Template::Offer, &offer, &test_profile(), &CompileOptions::default()).expect("offer PDF");
        assert!(pdf.starts_with(b"%PDF"));
        if let Some(dir) = pdf_dir() {
            std::fs::write(dir.join("offer.pdf"), &pdf).unwrap();
        }
    }

    fn text_of(name: &str, pdf: &[u8]) -> Option<String> {
        assert!(pdf.starts_with(b"%PDF"));
        if let Some(dir) = pdf_dir() {
            std::fs::write(dir.join(name), pdf).unwrap();
        }
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("test.pdf");
        std::fs::write(&file, pdf).unwrap();
        let out = std::process::Command::new("pdftotext").arg("-layout").arg(&file).arg("-").output().ok();
        if out.is_none() {
            eprintln!("pdftotext not available, text not checked");
        }
        out.map(|o| String::from_utf8_lossy(&o.stdout).to_string())
    }

    fn assert_text(name: &str, pdf: &[u8], present: &[&str], absent: &[&str]) {
        let Some(text) = text_of(name, pdf) else { return };
        for needle in present {
            assert!(text.contains(needle), "{name}: {needle:?} missing in {text}");
        }
        for needle in absent {
            assert!(!text.contains(needle), "{name}: {needle:?} should not be in {text}");
        }
    }

    #[test]
    fn invoice_prints_quantities_bank_details_and_no_retention_of_title() {
        let pdf = render_invoice(&sample_invoice(), &test_profile()).expect("invoice PDF");
        assert_text(
            "invoice-text.pdf",
            &pdf,
            &["01.–12.11.2026", "0,25", "USt-IdNr.", "DE999888777", "Testbank", "BYLADEM1001", "DE02 1203"],
            &["Eigentum", "Logo hinzufügen"],
        );
    }

    #[test]
    fn empty_bic_leaves_no_line_and_a_tax_number_gets_its_own_label() {
        let mut profile = test_profile();
        profile.bic = None;
        profile.bank_name = None;
        profile.tax_id = "12/345/67890".into();
        let pdf = render_invoice(&sample_invoice(), &profile).expect("invoice PDF");
        assert_text("invoice-no-bic.pdf", &pdf, &["Steuernummer", "12/345/67890"], &["BIC", "Bank:", "USt-IdNr."]);
    }

    fn small_business_invoice() -> (Value, UserProfile) {
        let mut invoice = sample_invoice();
        for item in invoice["items"].as_array_mut().unwrap() {
            item["vat_rate"]["percentage"] = json!(0);
        }
        invoice["totals"]["vat_breakdown"] = json!([]);
        invoice["totals"]["total"]["amount"] = json!(43.88);
        let profile = UserProfile { small_business: true, ..test_profile() };
        (invoice, profile)
    }

    #[test]
    fn small_business_invoice_and_offer_note() {
        let (invoice, profile) = small_business_invoice();
        let pdf = render_invoice(&invoice, &profile).expect("invoice PDF");
        assert_text("invoice-19.pdf", &pdf, &["§ 19 UStG", "43,88"], &["MwSt. ("]);
    }

    fn cancellation() -> Value {
        let mut data = sample_invoice();
        data["metadata"] = json!({
            "credit_note_number": "RE-002",
            "date": { "date": "2026-11-20" },
            "invoice_reference": "RE-001"
        });
        data.as_object_mut().unwrap().remove("payment");
        data
    }

    #[test]
    fn cancellation_invoice_names_the_cancelled_one() {
        let pdf = render_invoice(&cancellation(), &test_profile()).expect("cancellation PDF");
        assert_text(
            "storno.pdf",
            &pdf,
            &["Stornorechnung", "RE-002", "RE-001", "49,82"],
            &["Gutschrift", "Logo hinzufügen", "Zahlbar"],
        );
    }

    #[test]
    fn e_invoice_embeds_xml_for_invoice_cancellation_and_small_business() {
        let profile = UserProfile { e_invoice: true, ..test_profile() };
        let xml = zugferd_xml(&sample_invoice(), &profile).unwrap();
        assert!(xml.contains("<ram:TypeCode>380</ram:TypeCode>") && xml.contains("DE999888777"));
        let xml = zugferd_xml(&cancellation(), &profile).unwrap();
        assert!(xml.contains("<ram:TypeCode>381</ram:TypeCode>") && xml.contains("RE-001"));
        let (exempt, small) = small_business_invoice();
        let xml = zugferd_xml(&exempt, &small).unwrap();
        assert!(xml.contains("<ram:CategoryCode>E</ram:CategoryCode>") && xml.contains("§ 19 UStG"));

        for (name, data) in [("e-invoice.pdf", sample_invoice()), ("e-storno.pdf", cancellation())] {
            let pdf = render_invoice(&data, &profile).expect("e-invoice PDF");
            assert!(pdf.windows(12).any(|w| w == b"factur-x.xml"), "{name} has no attachment");
            text_of(name, &pdf);
        }
    }

    #[test]
    fn e_invoice_with_an_incomplete_address_names_the_problem() {
        let profile = UserProfile { e_invoice: true, ..test_profile() };
        let mut invoice = sample_invoice();
        invoice["recipient"]["address"]["postal_code"] = json!("");
        let error = render_invoice(&invoice, &profile).unwrap_err();
        assert!(error.contains("E-Rechnung") && error.contains("postal_code"), "{error}");
    }

    #[test]
    fn logo_file_is_used_and_a_missing_one_is_an_error() {
        let dir = tempfile::tempdir().unwrap();
        let logo = dir.path().join("company-logo.svg");
        std::fs::write(
            &logo,
            r##"<svg xmlns="http://www.w3.org/2000/svg" width="60" height="20"><rect width="60" height="20" fill="#d02020"/></svg>"##,
        )
        .unwrap();
        let mut profile = test_profile();
        profile.logo = Some(logo.to_string_lossy().to_string());
        let pdf = render_invoice(&sample_invoice(), &profile).expect("invoice PDF with logo");
        text_of("invoice-logo.pdf", &pdf);

        profile.logo = Some("/definitely/not/here.png".into());
        assert!(render_invoice(&sample_invoice(), &profile).unwrap_err().contains("Logo-Datei nicht gefunden"));
    }

    #[test]
    fn invoice_numbers_with_reserved_characters_give_valid_file_names() {
        assert_eq!(safe_file_name("Rechnung-RE:2026-1.pdf"), "Rechnung-RE-2026-1.pdf");
    }
}
