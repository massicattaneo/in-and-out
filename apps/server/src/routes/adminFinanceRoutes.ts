import type { Hono } from "hono";
import { handleBbvaCsvUpload, handleBbvaXlsxExport } from "./adminFinance/bbvaHandlers.js";
import {
  handleAnnualReportPdfExport,
  handleQuarterBillsPdfExport,
  handleSupplierAuditPdfExport,
} from "./adminFinance/pdfReportHandlers.js";
import type { RegisterAdminFinanceRoutesOptions } from "./adminFinance/sessionGuard.js";
import {
  handleGestoriaZipExport,
  handleSupplierInvoicePdfDownload,
  handleSupplierInvoiceUpload,
} from "./adminFinance/supplierInvoiceHandlers.js";

export type { RegisterAdminFinanceRoutesOptions } from "./adminFinance/sessionGuard.js";

/**
 * Registers binary admin finance routes:
 * - `POST /api/admin/finance/bbva-upload` (multipart CSV upload & deduplicated import)
 * - `POST /api/admin/finance/bbva-export` (server-side `.xlsx` export of BBVA entries)
 * - `POST /api/admin/finance/bills-pdf` (quarterly issued bills PDF export)
 * - `POST /api/admin/finance/annual-report-pdf` (annual financial report PDF export)
 * - `GET  /api/admin/finance/supplier-invoices/:id/pdf` (supplier invoice PDF download/inline)
 * - `POST /api/admin/finance/supplier-invoices/upload` (manual supplier invoice upload)
 * - `POST /api/admin/finance/supplier-invoices/export` (gestoría ZIP package export)
 */
export function registerAdminFinanceRoutes(
  app: Hono,
  options: RegisterAdminFinanceRoutesOptions,
): void {
  app.post("/api/admin/finance/bbva-upload", (c) => handleBbvaCsvUpload(c, options));
  app.post("/api/admin/finance/bbva-export", (c) => handleBbvaXlsxExport(c, options));
  app.post("/api/admin/finance/bills-pdf", (c) => handleQuarterBillsPdfExport(c, options));
  app.post("/api/admin/finance/annual-report-pdf", (c) => handleAnnualReportPdfExport(c, options));
  app.post("/api/admin/finance/supplier-audit-pdf", (c) =>
    handleSupplierAuditPdfExport(c, options),
  );
  app.get("/api/admin/finance/supplier-invoices/:id/pdf", (c) =>
    handleSupplierInvoicePdfDownload(c, options),
  );
  app.post("/api/admin/finance/supplier-invoices/upload", (c) =>
    handleSupplierInvoiceUpload(c, options),
  );
  app.post("/api/admin/finance/supplier-invoices/export", (c) =>
    handleGestoriaZipExport(c, options),
  );
}
