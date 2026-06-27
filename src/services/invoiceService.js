import { getBalance, getInvoiceTotal, getPaidTotal } from "../utils/invoiceMath.js";

const STORAGE_KEY = "rentledger.invoices";
const TENANTS_KEY = "rentledger.tenants";
const EXPENSES_KEY = "rentledger.expenses";
const COMPANY_SETTINGS_KEY = "rentledger.companySettings";

let currentUser = null;

function setCurrentUser(user) {
  currentUser = user?.id ? user : null;
}

function requireOwnerId() {
  if (!currentUser?.id) {
    throw new Error("Please login again before opening invoices.");
  }

  return currentUser.id;
}

function belongsToOwner(invoice, ownerId) {
  return invoice?.ownerId === ownerId;
}

function claimLegacyInvoicesForOwner(invoices, ownerId) {
  const ownerAlreadyHasInvoices = invoices.some((invoice) => invoice.ownerId === ownerId);
  const hasLegacyInvoices = invoices.some((invoice) => !invoice.ownerId || invoice.ownerId === "legacy");

  if (!hasLegacyInvoices || ownerAlreadyHasInvoices) {
    return { invoices, changed: false };
  }

  return {
    invoices: invoices.map((invoice) =>
      !invoice.ownerId || invoice.ownerId === "legacy" ? { ...invoice, ownerId } : invoice
    ),
    changed: true
  };
}

function createId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function loadLocal() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) ?? [];
  } catch {
    return [];
  }
}

function saveLocal(invoices) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(invoices));
}

function loadCollection(key) {
  try { return JSON.parse(localStorage.getItem(key)) ?? []; } catch { return []; }
}

function saveCollection(key, items) {
  localStorage.setItem(key, JSON.stringify(items));
}

function claimLegacyItemsForOwner(items, ownerId) {
  const ownerAlreadyHasItems = items.some((item) => item.ownerId === ownerId);
  const hasLegacyItems = items.some((item) => !item.ownerId || item.ownerId === "legacy");
  if (!hasLegacyItems || ownerAlreadyHasItems) return { items, changed: false };
  return {
    items: items.map((item) => (!item.ownerId || item.ownerId === "legacy" ? { ...item, ownerId } : item)),
    changed: true
  };
}

function sortByCreatedAt(items) {
  return [...items].sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
}

function withCalculatedStatus(invoice) {
  const total = getInvoiceTotal(invoice);
  const paid = getPaidTotal(invoice.payments || []);
  const balance = getBalance(invoice);

  if (paid >= total && total > 0) return { ...invoice, status: "paid" };
  if (invoice.status === "overdue") return { ...invoice, status: "overdue" };
  if (balance > 0 && invoice.status === "paid") return { ...invoice, status: "sent" };
  return invoice;
}

function buildingPrefix(settings) {
  const name = String(settings?.buildingName || settings?.companyName || "Mahanaz Monsur Tower").trim();
  const words = name.match(/[A-Za-z0-9]+/g) || ["MMT"];
  const prefix = words.map((word) => word[0]).join("").toUpperCase().slice(0, 5);
  return prefix || "MMT";
}

function nextInvoiceNumber(invoices, settings) {
  const prefix = buildingPrefix(settings);
  const highest = invoices.reduce((max, invoice) => {
    const match = String(invoice.invoiceNumber || "").match(/-(\d+)$/);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);

  return `${prefix}-${String(highest + 1).padStart(4, "0")}`;
}

const browserApi = {
  async getCompanySettings() {
    const ownerId = requireOwnerId();
    const allSettings = loadCollection(COMPANY_SETTINGS_KEY);
    return allSettings.find((item) => item.ownerId === ownerId) || {
      ownerId,
      companyName: "Mahanaz Monsur Tower-1",
      buildingName: "Mahanaz Monsur Tower-1",
      address: "Road-130, House-11/A, Gulshan-1, Dhaka-1212",
      phone: "",
      email: ""
    };
  },

  async saveCompanySettings(payload) {
    const ownerId = requireOwnerId();
    const settings = { ...payload, ownerId, updatedAt: new Date().toISOString() };
    const items = loadCollection(COMPANY_SETTINGS_KEY).filter((item) => item.ownerId !== ownerId);
    saveCollection(COMPANY_SETTINGS_KEY, [settings, ...items]);
    return settings;
  },

  async listInvoices() {
    const ownerId = requireOwnerId();
    const loadedInvoices = loadLocal();
    const { invoices, changed } = claimLegacyInvoicesForOwner(loadedInvoices, ownerId);

    if (changed) saveLocal(invoices);

    return invoices.filter((invoice) => belongsToOwner(invoice, ownerId)).map(withCalculatedStatus);
  },

  async getInvoice(id) {
    const ownerId = requireOwnerId();
    const invoice = loadLocal().find((item) => item.id === id && belongsToOwner(item, ownerId));
    return invoice ? withCalculatedStatus(invoice) : null;
  },

  async createInvoice(payload) {
    const ownerId = requireOwnerId();
    const invoices = loadLocal();
    const ownerInvoices = invoices.filter((invoice) => belongsToOwner(invoice, ownerId));
    const invoice = withCalculatedStatus({
      id: createId(),
      ownerId,
      ownerEmail: currentUser.email,
      invoiceNumber: nextInvoiceNumber(ownerInvoices, await this.getCompanySettings()),
      status: "draft",
      issuedDate: todayIso(),
      createdAt: new Date().toISOString(),
      payments: [],
      ...payload
    });

    saveLocal([invoice, ...invoices]);
    return invoice;
  },

  async updateInvoice(id, patch) {
    const ownerId = requireOwnerId();
    let updated = null;
    const invoices = loadLocal().map((invoice) => {
      if (invoice.id !== id || !belongsToOwner(invoice, ownerId)) return invoice;
      updated = withCalculatedStatus({ ...invoice, ...patch, ownerId });
      return updated;
    });

    saveLocal(invoices);
    return updated;
  },

  async deleteInvoice(id) {
    const ownerId = requireOwnerId();
    saveLocal(loadLocal().filter((invoice) => invoice.id !== id || !belongsToOwner(invoice, ownerId)));
  },

  async addPayment(payload) {
    const ownerId = requireOwnerId();
    const companySettings = await this.getCompanySettings();
    const payment = {
      id: createId(),
      createdAt: new Date().toISOString(),
      ...payload,
      amount: Number(payload.amount || 0),
      stamp: {
        stampId: `${buildingPrefix(companySettings)}-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
        paymentType: payload.method || "Cash",
        paymentDate: payload.date || todayIso()
      }
    };

    let savedPayment = null;
    const invoices = loadLocal().map((invoice) => {
      if (invoice.id !== payload.invoiceId || !belongsToOwner(invoice, ownerId)) return invoice;
      savedPayment = payment;
      return withCalculatedStatus({
        ...invoice,
        payments: [payment, ...(invoice.payments || [])]
      });
    });

    saveLocal(invoices);
    return savedPayment;
  },

  async deletePayment(id) {
    const ownerId = requireOwnerId();
    const invoices = loadLocal().map((invoice) => {
      if (!belongsToOwner(invoice, ownerId)) return invoice;
      return withCalculatedStatus({
        ...invoice,
        payments: (invoice.payments || []).filter((payment) => payment.id !== id)
      });
    });

    saveLocal(invoices);
  },


  async listTenants() {
    const ownerId = requireOwnerId();
    const loaded = loadCollection(TENANTS_KEY);
    const { items, changed } = claimLegacyItemsForOwner(loaded, ownerId);
    if (changed) saveCollection(TENANTS_KEY, items);
    return sortByCreatedAt(items.filter((tenant) => tenant.ownerId === ownerId));
  },

  async createTenant(payload) {
    const ownerId = requireOwnerId();
    const tenant = {
      id: createId(), ownerId, createdAt: new Date().toISOString(),
      name: payload.name || "", company: payload.company || "", flat: payload.flat || "",
      phone: payload.phone || "", email: payload.email || "", rentAmount: Number(payload.rentAmount || 0),
      notes: payload.notes || "",
      defaultPurpose: payload.defaultPurpose || "Monthly Rent & Service Charge",
      recurringItems: payload.recurringItems || []
    };
    saveCollection(TENANTS_KEY, [tenant, ...loadCollection(TENANTS_KEY)]);
    return tenant;
  },

  async updateTenant(id, patch) {
    const ownerId = requireOwnerId();
    let updated = null;
    const tenants = loadCollection(TENANTS_KEY).map((tenant) => {
      if (tenant.id !== id || tenant.ownerId !== ownerId) return tenant;
      updated = { ...tenant, ...patch, ownerId, rentAmount: Number(patch.rentAmount ?? tenant.rentAmount ?? 0), recurringItems: patch.recurringItems ?? tenant.recurringItems ?? [] };
      return updated;
    });
    saveCollection(TENANTS_KEY, tenants);
    return updated;
  },

  async deleteTenant(id) {
    const ownerId = requireOwnerId();
    saveCollection(TENANTS_KEY, loadCollection(TENANTS_KEY).filter((tenant) => tenant.id !== id || tenant.ownerId !== ownerId));
  },

  async listExpenses() {
    const ownerId = requireOwnerId();
    const loaded = loadCollection(EXPENSES_KEY);
    const { items, changed } = claimLegacyItemsForOwner(loaded, ownerId);
    if (changed) saveCollection(EXPENSES_KEY, items);
    return sortByCreatedAt(items.filter((expense) => expense.ownerId === ownerId)).map((expense) => ({ ...expense, amount: Number(expense.amount || 0) }));
  },

  async createExpense(payload) {
    const ownerId = requireOwnerId();
    const expense = {
      id: createId(), ownerId, createdAt: new Date().toISOString(),
      title: payload.title || "", category: payload.category || "Other", amount: Number(payload.amount || 0),
      month: payload.month || "", year: Number(payload.year || new Date().getFullYear()),
      date: payload.date || todayIso(), notes: payload.notes || ""
    };
    saveCollection(EXPENSES_KEY, [expense, ...loadCollection(EXPENSES_KEY)]);
    return expense;
  },

  async updateExpense(id, patch) {
    const ownerId = requireOwnerId();
    let updated = null;
    const expenses = loadCollection(EXPENSES_KEY).map((expense) => {
      if (expense.id !== id || expense.ownerId !== ownerId) return expense;
      updated = { ...expense, ...patch, ownerId, amount: Number(patch.amount ?? expense.amount ?? 0), year: Number(patch.year ?? expense.year ?? new Date().getFullYear()) };
      return updated;
    });
    saveCollection(EXPENSES_KEY, expenses);
    return updated;
  },

  async deleteExpense(id) {
    const ownerId = requireOwnerId();
    saveCollection(EXPENSES_KEY, loadCollection(EXPENSES_KEY).filter((expense) => expense.id !== id || expense.ownerId !== ownerId));
  },

  async downloadPdf(invoice) {
    invoice.companySettings = await this.getCompanySettings();
    const printWindow = window.open("", "_blank");
    if (!printWindow) return null;

    const charges = [{ label: "Monthly Rent", amount: invoice.rentAmount }, ...(invoice.additionalCharges || [])];
    const payments = invoice.payments || [];
    const total = getInvoiceTotal(invoice);
    const paid = getPaidTotal(payments);
    const balance = getBalance(invoice);

    const rowsHtml = charges
      .map(
        (charge) => `
          <tr>
            <td>${charge.label || "Additional Charge"}</td>
            <td class="amount">$${Number(charge.amount || 0).toFixed(2)}</td>
          </tr>`
      )
      .join("");

    const paymentsHtml = payments.length
      ? payments
          .map(
            (payment) => `
              <tr>
                <td>$${Number(payment.amount || 0).toFixed(2)}</td>
                <td>${payment.method || ""}</td>
                <td>${payment.date || ""}</td>
                <td>${payment.reference || "-"}</td>
              </tr>`
          )
          .join("")
      : `<tr><td colspan="4">No payments recorded.</td></tr>`;

    const copyHtml = (copyLabel) => `
      <section class="invoice-copy">
        <header class="brand-header">
          <div>
            <h1>RentLedger</h1>
            <p>Invoice Management</p>
          </div>
          <div class="copy-label">${copyLabel}</div>
        </header>

        <div class="hero">
          <div>
            <p class="eyebrow">Invoice No.</p>
            <h2>${invoice.invoiceNumber}</h2>
            <span class="status">${balance <= 0 ? "PAID" : (invoice.status || "DRAFT").toUpperCase()}</span>
          </div>
          <div class="balance">
            <p>Balance Due</p>
            <strong>$${balance.toFixed(2)}</strong>
            <span>Due ${invoice.dueDate}</span>
          </div>
        </div>

        <div class="cards">
          <div class="card">
            <p class="eyebrow">Bill To</p>
            <h3>${invoice.tenantName}</h3>
            <p>${invoice.tenantEmail || ""}</p>
            <p>${invoice.tenantPhone || ""}</p>
          </div>
          <div class="card">
            <p class="eyebrow">Property</p>
            <h3>${invoice.propertyAddress}</h3>
            <p>${invoice.unit || ""}</p>
          </div>
          <div class="card meta-card">
            <div><span>Rent Month</span><strong>${invoice.rentMonth}</strong></div>
            <div><span>Issued</span><strong>${invoice.issuedDate || ""}</strong></div>
            <div><span>Due Date</span><strong>${invoice.dueDate}</strong></div>
          </div>
        </div>

        <table>
          <thead><tr><th>Description</th><th class="amount">Amount</th></tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>

        <div class="totals">
          <div><span>Subtotal</span><strong>$${total.toFixed(2)}</strong></div>
          <div><span>Total Paid</span><strong class="green">$${paid.toFixed(2)}</strong></div>
          <div><span>Balance Due</span><strong class="${balance > 0 ? "red" : "green"}">$${balance.toFixed(2)}</strong></div>
        </div>

        <div class="card wide">
          <p class="eyebrow">Payment History</p>
          <table class="payment-table">
            <tbody>${paymentsHtml}</tbody>
          </table>
        </div>

        <div class="card wide">
          <p class="eyebrow">Notes</p>
          <p>${invoice.notes || "No notes added."}</p>
        </div>
      </section>
    `;

    const html = `
      <html>
        <head>
          <title>${invoice.invoiceNumber} PDF</title>
          <style>
            @page { size: A4; margin: 0; }
            * { box-sizing: border-box; }
            body { margin: 0; background: #eef4f8; color: #101828; font-family: Arial, sans-serif; }
            .invoice-copy { min-height: 297mm; padding: 32px 42px; page-break-after: always; background: #eef4f8; }
            .brand-header { margin: -32px -42px 28px; padding: 30px 42px; background: #061d2a; color: white; display: flex; justify-content: space-between; align-items: center; }
            h1 { margin: 0; font-size: 28px; } h2 { margin: 6px 0 10px; font-size: 32px; } h3 { margin: 6px 0 8px; }
            p { margin: 3px 0; color: #5f6f7f; } .copy-label, .status { border-radius: 999px; padding: 7px 13px; background: #dbeafe; color: #1d4ed8; font-weight: 700; font-size: 12px; }
            .hero, .card, table, .totals { background: white; border: 1px solid #d8e1e8; border-radius: 14px; box-shadow: 0 2px 5px rgba(15,23,42,.05); }
            .hero { display: flex; justify-content: space-between; padding: 24px; margin-bottom: 16px; }
            .eyebrow { color: #004b82; text-transform: uppercase; font-weight: 700; font-size: 11px; letter-spacing: .05em; }
            .balance { text-align: right; } .balance strong { display: block; font-size: 28px; color: ${balance > 0 ? "#ef233c" : "#0ca64b"}; }
            .cards { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-bottom: 16px; }
            .card { padding: 18px; } .wide, .meta-card { grid-column: 1 / -1; }
            .meta-card { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; }
            .meta-card span { display:block; color:#5f6f7f; font-size:12px; }
            table { width: 100%; border-collapse: collapse; overflow: hidden; margin-bottom: 16px; }
            th, td { padding: 13px 18px; border-bottom: 1px solid #e6edf3; text-align: left; }
            th { background: #f6f9fc; color: #5f6f7f; text-transform: uppercase; font-size: 12px; }
            .amount { text-align: right; font-weight: 700; }
            .totals { margin-left: auto; width: 280px; padding: 16px 18px; margin-bottom: 16px; }
            .totals div { display: flex; justify-content: space-between; padding: 7px 0; }
            .green { color: #0ca64b; } .red { color: #ef233c; }
            .payment-table { box-shadow: none; border: 0; margin: 10px 0 0; }
          </style>
        </head>
        <body>
          ${copyHtml("Tenant Copy")}
          ${copyHtml("Office Copy")}
          <script>window.onload = () => window.print();</script>
        </body>
      </html>
    `;

    printWindow.document.write(html);
    printWindow.document.close();
    return { message: "Print dialog opened with Tenant Copy and Office Copy." };
  }};

const electronApi = {
  async getCompanySettings() {
    return window.electronAPI.settings.getCompany(requireOwnerId());
  },
  async saveCompanySettings(payload) {
    return window.electronAPI.settings.saveCompany({ ...payload, ownerId: requireOwnerId() });
  },
  async listInvoices() {
    return window.electronAPI.invoices.list(requireOwnerId());
  },
  async getInvoice(id) {
    return window.electronAPI.invoices.get(id, requireOwnerId());
  },
  async createInvoice(payload) {
    return window.electronAPI.invoices.create({
      ...payload,
      ownerId: requireOwnerId(),
      ownerEmail: currentUser?.email || ""
    });
  },
  async updateInvoice(id, patch) {
    return window.electronAPI.invoices.update(id, patch, requireOwnerId());
  },
  async deleteInvoice(id) {
    return window.electronAPI.invoices.delete(id, requireOwnerId());
  },
  async addPayment(payload) {
    return window.electronAPI.payments.create({ ...payload, ownerId: requireOwnerId() });
  },
  async deletePayment(id) {
    return window.electronAPI.payments.delete(id, requireOwnerId());
  },
  async listTenants() { return window.electronAPI.tenants.list(requireOwnerId()); },
  async createTenant(payload) { return window.electronAPI.tenants.create({ ...payload, ownerId: requireOwnerId() }); },
  async updateTenant(id, patch) { return window.electronAPI.tenants.update(id, patch, requireOwnerId()); },
  async deleteTenant(id) { return window.electronAPI.tenants.delete(id, requireOwnerId()); },
  async listExpenses() { return window.electronAPI.expenses.list(requireOwnerId()); },
  async createExpense(payload) { return window.electronAPI.expenses.create({ ...payload, ownerId: requireOwnerId() }); },
  async updateExpense(id, patch) { return window.electronAPI.expenses.update(id, patch, requireOwnerId()); },
  async deleteExpense(id) { return window.electronAPI.expenses.delete(id, requireOwnerId()); },
  async downloadPdf(invoice) {
    const companySettings = await this.getCompanySettings();
    invoice = { ...invoice, companySettings };
    if (window.electronAPI.pdf.generateSet) {
      return window.electronAPI.pdf.generateSet(invoice);
    }
    return window.electronAPI.pdf.generate(invoice);
  }
};

const invoiceService = window.electronAPI ? electronApi : browserApi;
invoiceService.setCurrentUser = setCurrentUser;

export default invoiceService;
