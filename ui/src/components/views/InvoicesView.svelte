<!-- @module:projects -->
<script lang="ts">
    import {
        $clients as clientsStore,
        $projects as projectsStore,
    } from "../../stores/projectStore";
    import { $tasks as tasksStore } from "../../stores/taskStore";
    import { $timeEntries as timeEntriesStore } from "../../stores/timerStore";
    import { $termine as termineStore } from "../../stores/terminStore";
    import {
        $billingItems as billingItemsStore,
        $unlockedBillingItemIds as unlockedBillingItemIdsStore,
    } from "../../stores/billingStore";
    import { $services as servicesStore } from "../../stores/serviceStore";
    import {
        $invoices as invoicesStore,
        $selectedInvoiceId as selectedInvoiceIdStore,
        updateInvoice,
        removeInvoice,
    } from "../../stores/invoiceStore";
    import {
        $appConfig as appConfigStore,
        missingPdfProfileFields,
    } from "../../stores/configStore";
    import { toast } from "../../stores/toastStore";
    import { confirmAction } from "../../stores/confirmStore";
    import { isTauriAvailable } from "../../lib/platform";
    import { generateInvoice } from "../../lib/invoiceService";
    import { buildInvoicePayload } from "../../lib/invoicePayload";
    import { createCancellationDraft, createInvoiceDraft } from "../../lib/invoiceCreate";
    import { billedReferences } from "../../lib/invoiceImport";
    import type { Invoice } from "../../domain/types";
    import InvoiceList from "../modals/InvoiceList.svelte";
    import InvoiceEditor from "../modals/InvoiceEditor.svelte";

    $: clients = [...$clientsStore];
    $: projects = [...$projectsStore];
    $: tasks = [...$tasksStore];
    $: services = [...$servicesStore];
    $: invoices = [...$invoicesStore];
    $: appConfig = $appConfigStore;
    $: missingProfileFields = appConfig ? missingPdfProfileFields(appConfig.profile) : [];

    let generatingPdf = false;

    $: selectedInvoiceId = $selectedInvoiceIdStore;
    $: selectedInvoice = selectedInvoiceId
        ? (invoices.find((i) => i.id === selectedInvoiceId) ?? null)
        : null;
    $: otherInvoiceNumbers = invoices
        .filter((i) => i.id !== selectedInvoiceId)
        .map((i) => i.invoiceNumber);
    $: blockedTaskIds = new Set(
        invoices
            .filter((i) => i.id !== selectedInvoiceId && i.status !== "cancelled")
            .flatMap((i) => i.lineItems.flatMap((li) => li.taskIds)),
    );

    $: original = invoices.find((i) => i.id === selectedInvoice?.cancels);
    $: cancellation = invoices.find((i) => i.cancels && i.cancels === selectedInvoiceId);

    let creatingInvoice = false;

    async function createNewInvoice() {
        creatingInvoice = true;
        await createInvoiceDraft();
        creatingInvoice = false;
    }

    function updateSelectedInvoice(
        patch: Partial<Omit<Invoice, "id" | "createdAt">>,
    ) {
        if (!selectedInvoice) return;
        // Anmerkungen stehen nicht im PDF.
        const printed = Object.keys(patch).some((key) => key !== "notes");
        updateInvoice(selectedInvoice.id, printed && selectedInvoice.pdfPath ? { ...patch, pdfStale: true } : patch);
    }

    async function deleteSelectedInvoice() {
        if (!selectedInvoice) return;
        const { id, invoiceNumber } = selectedInvoice;
        if (await confirmAction({ title: `Rechnung „${invoiceNumber}“ löschen?`, confirmLabel: "Löschen", danger: true })) {
            removeInvoice(id);
        }
    }

    async function setSelectedInvoiceStatus(status: Invoice["status"]) {
        if (!selectedInvoice) return;
        const { id, invoiceNumber, cancels } = selectedInvoice;
        if (cancels) {
            updateInvoice(id, { status: "cancelled" });
            updateInvoice(cancels, { status: "cancelled" });
            toast(`Rechnung ${original?.invoiceNumber} ist storniert.`, "success", 3500);
            return;
        }
        if (
            status === "draft" &&
            !(await confirmAction({
                title: `Rechnung „${invoiceNumber}“ wieder auf „Entwurf“ setzen?`,
                message: "Nur richtig, wenn sie noch nicht beim Kunden ist. Sonst storniere sie und schreibe eine neue.",
                confirmLabel: "Auf Entwurf setzen",
            }))
        ) {
            return;
        }
        updateInvoice(id, { status });
        toast(
            status === "sent"
                ? "Rechnung als gesendet markiert."
                : status === "paid"
                  ? "Rechnung als bezahlt markiert."
                  : "Rechnung wieder auf Entwurf gesetzt.",
            "success",
            3500,
        );
    }

    async function cancelSelectedInvoice() {
        if (!selectedInvoice) return;
        if (cancellation) {
            selectedInvoiceIdStore.set(cancellation.id);
            return;
        }
        const invoice = selectedInvoice;
        if (
            await confirmAction({
                title: `Rechnung „${invoice.invoiceNumber}“ stornieren?`,
                message: "Es entsteht ein Entwurf der Stornorechnung mit eigener Nummer. Storniert ist die Rechnung, sobald du das Storno als gesendet markierst.",
                confirmLabel: "Storno anlegen",
            })
        ) {
            await createCancellationDraft(invoice);
        }
    }

    async function generateSelectedInvoicePdf() {
        if (!selectedInvoice || !appConfig) return;
        const client = clients.find((entry) => entry.id === selectedInvoice.clientId);
        if (!client) return;

        const { id, pdfPath } = selectedInvoice;
        generatingPdf = true;
        try {
            const path = await generateInvoice(
                buildInvoicePayload(selectedInvoice, client, appConfig.profile, original),
                appConfig,
                pdfPath,
            );
            updateInvoice(id, { pdfPath: path, pdfStale: false });
            toast(`PDF gespeichert: ${path}`, "success", 5500);
        } catch (error) {
            toast(`PDF-Erstellung fehlgeschlagen: ${String(error)}`, "error", 5500);
        } finally {
            generatingPdf = false;
        }
    }
</script>

<div class="flex-1 flex flex-col overflow-hidden">
    {#if !selectedInvoice}
        <InvoiceList
            {invoices}
            {clients}
            creating={creatingInvoice}
            onCreate={createNewInvoice}
            onSelect={(invoiceId) => selectedInvoiceIdStore.set(invoiceId)}
        />
    {:else}
        {#key selectedInvoice.id}
            <InvoiceEditor
                invoice={selectedInvoice}
                {clients}
                {services}
                {tasks}
                {projects}
                {appConfig}
                {missingProfileFields}
                billingItems={$billingItemsStore}
                unlockedBillingItemIds={$unlockedBillingItemIdsStore}
                timeEntries={$timeEntriesStore}
                termine={$termineStore}
                {blockedTaskIds}
                billed={billedReferences(invoices)}
                {original}
                {cancellation}
                {otherInvoiceNumbers}
                pdfBusy={generatingPdf}
                pdfAvailable={isTauriAvailable()}
                onBack={() => selectedInvoiceIdStore.set(null)}
                onUpdate={updateSelectedInvoice}
                onDelete={deleteSelectedInvoice}
                onGeneratePdf={generateSelectedInvoicePdf}
                onSetStatus={setSelectedInvoiceStatus}
                onCancel={cancelSelectedInvoice}
                onOpenInvoice={(invoiceId) => selectedInvoiceIdStore.set(invoiceId)}
            />
        {/key}
    {/if}
</div>
