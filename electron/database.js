import sqlite3 from "sqlite3";
import path from "node:path";
import { app } from "electron";
import { randomUUID } from "node:crypto";

let db;

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function onRun(error) {
      if (error) reject(error);
      else resolve(this);
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (error, row) => {
      if (error) reject(error);
      else resolve(row);
    });
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (error, rows) => {
      if (error) reject(error);
      else resolve(rows);
    });
  });
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function requireOwnerId(ownerId) {
  const safeOwnerId = String(ownerId || "").trim();
  if (!safeOwnerId) throw new Error("Missing logged-in user. Please login again.");
  return safeOwnerId;
}

async function columnExists(tableName, columnName) {
  const columns = await all(`PRAGMA table_info(${tableName})`);
  return columns.some((column) => column.name === columnName);
}

async function ensureColumn(tableName, columnName, sqlDefinition) {
  if (!(await columnExists(tableName, columnName))) {
    await run(`ALTER TABLE ${tableName} ADD COLUMN ${sqlDefinition}`);
  }
}

async function claimLegacyInvoicesForOwner(ownerId) {
  const ownerCount = await get("SELECT COUNT(*) AS count FROM invoices WHERE owner_id = ?", [ownerId]);
  const legacyCount = await get(
    "SELECT COUNT(*) AS count FROM invoices WHERE owner_id IS NULL OR owner_id = '' OR owner_id = 'legacy'"
  );

  if (Number(ownerCount?.count || 0) === 0 && Number(legacyCount?.count || 0) > 0) {
    await run("UPDATE invoices SET owner_id = ? WHERE owner_id IS NULL OR owner_id = '' OR owner_id = 'legacy'", [
      ownerId
    ]);
  }
}

function parseInvoice(row, payments = []) {
  if (!row) return null;

  const invoice = {
    id: row.id,
    ownerId: row.owner_id,
    invoiceNumber: row.invoice_number,
    tenantName: row.tenant_name,
    tenantEmail: row.tenant_email,
    tenantPhone: row.tenant_phone,
    propertyAddress: row.property_address,
    unit: row.unit,
    rentMonth: row.rent_month,
    dueDate: row.due_date,
    rentAmount: Number(row.rent_amount || 0),
    additionalCharges: JSON.parse(row.additional_charges_json || "[]"),
    notes: row.notes,
    status: row.status,
    issuedDate: row.issued_date,
    createdAt: row.created_at,
    payments,
    tenantSignature: row.tenant_signature || "",
    officeSignature: row.office_signature || ""
  };

  const totalDue =
    invoice.rentAmount + invoice.additionalCharges.reduce((sum, charge) => sum + Number(charge.amount || 0), 0);
  const totalPaid = payments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0);

  return {
    ...invoice,
    totalDue,
    totalPaid,
    balance: Math.max(0, totalDue - totalPaid),
    status: totalPaid >= totalDue && totalDue > 0 ? "paid" : invoice.status === "paid" ? "sent" : invoice.status
  };
}

function parsePayment(row) {
  let stamp = null;
  if (row.stamp_id) {
    stamp = {
      id: row.stamp_id,
      stampId: row.stamp_code,
      paymentType: row.stamp_payment_type,
      paymentDate: row.stamp_payment_date,
      qrData: row.stamp_qr_data
    };
  }
  return {
    id: row.id,
    invoiceId: row.invoice_id,
    amount: Number(row.amount || 0),
    date: row.date,
    method: row.method,
    reference: row.reference,
    notes: row.notes,
    defaultPurpose: row.default_purpose || "Monthly Rent & Service Charge",
    recurringItems: JSON.parse(row.recurring_items_json || "[]"),
    createdAt: row.created_at,
    stamp
  };
}

function buildingPrefix(settings) {
  const name = String(settings?.buildingName || settings?.companyName || "Mahanaz Monsur Tower").trim();
  const words = name.match(/[A-Za-z0-9]+/g) || ["MMT"];
  const prefix = words.map((word) => word[0]).join("").toUpperCase().slice(0, 5);
  return prefix || "MMT";
}

async function nextInvoiceNumber(ownerId) {
  const settings = await getCompanySettings(ownerId);
  const prefix = buildingPrefix(settings);
  const rows = await all("SELECT invoice_number FROM invoices WHERE owner_id = ?", [ownerId]);
  const highest = rows.reduce((max, row) => {
    const match = String(row.invoice_number || "").match(/-(\d+)$/);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
  return `${prefix}-${String(highest + 1).padStart(4, "0")}`;
}

export async function initDatabase() {
  const dbPath = path.join(app.getPath("userData"), "rentledger.sqlite");
  db = new sqlite3.Database(dbPath);

  await run(`
    CREATE TABLE IF NOT EXISTS invoices (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL DEFAULT 'legacy',
      invoice_number TEXT NOT NULL UNIQUE,
      tenant_name TEXT NOT NULL,
      tenant_email TEXT,
      tenant_phone TEXT,
      property_address TEXT NOT NULL,
      unit TEXT,
      rent_month TEXT NOT NULL,
      due_date TEXT NOT NULL,
      rent_amount REAL NOT NULL,
      additional_charges_json TEXT NOT NULL,
      notes TEXT,
      status TEXT NOT NULL,
      issued_date TEXT NOT NULL,
      created_at TEXT NOT NULL,
      tenant_signature TEXT,
      office_signature TEXT
    )
  `);

  await ensureColumn("invoices", "owner_id", "owner_id TEXT NOT NULL DEFAULT 'legacy'");
  await ensureColumn("invoices", "tenant_signature", "tenant_signature TEXT");
  await ensureColumn("invoices", "office_signature", "office_signature TEXT");

  await run(`
    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      invoice_id TEXT NOT NULL,
      amount REAL NOT NULL,
      date TEXT NOT NULL,
      method TEXT NOT NULL,
      reference TEXT,
      notes TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY(invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS tenants (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL DEFAULT 'legacy',
      name TEXT NOT NULL,
      company TEXT,
      flat TEXT,
      phone TEXT,
      email TEXT,
      rent_amount REAL NOT NULL DEFAULT 0,
      notes TEXT,
      created_at TEXT NOT NULL,
      tenant_signature TEXT,
      office_signature TEXT
    )
  `);

  await ensureColumn("tenants", "default_purpose", "default_purpose TEXT");
  await ensureColumn("tenants", "recurring_items_json", "recurring_items_json TEXT NOT NULL DEFAULT '[]'");

  await run(`
    CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL DEFAULT 'legacy',
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      amount REAL NOT NULL DEFAULT 0,
      month TEXT NOT NULL,
      year INTEGER NOT NULL,
      date TEXT NOT NULL,
      notes TEXT,
      created_at TEXT NOT NULL,
      tenant_signature TEXT,
      office_signature TEXT
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS company_settings (
      owner_id TEXT PRIMARY KEY,
      company_name TEXT NOT NULL,
      building_name TEXT NOT NULL,
      address TEXT NOT NULL,
      phone TEXT,
      email TEXT,
      updated_at TEXT NOT NULL
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS payment_stamps (
      id TEXT PRIMARY KEY,
      invoice_id TEXT NOT NULL,
      payment_id TEXT NOT NULL,
      stamp_code TEXT NOT NULL UNIQUE,
      payment_type TEXT NOT NULL,
      payment_date TEXT NOT NULL,
      qr_data TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY(invoice_id) REFERENCES invoices(id) ON DELETE CASCADE,
      FOREIGN KEY(payment_id) REFERENCES payments(id) ON DELETE CASCADE
    )
  `);
}

export async function listInvoices(ownerId) {
  const safeOwnerId = requireOwnerId(ownerId);
  await claimLegacyInvoicesForOwner(safeOwnerId);

  const rows = await all("SELECT * FROM invoices WHERE owner_id = ? ORDER BY created_at DESC", [safeOwnerId]);
  const invoices = [];

  for (const row of rows) {
    const paymentRows = await all("SELECT payments.*, payment_stamps.id AS stamp_id, payment_stamps.stamp_code, payment_stamps.payment_type AS stamp_payment_type, payment_stamps.payment_date AS stamp_payment_date, payment_stamps.qr_data AS stamp_qr_data FROM payments LEFT JOIN payment_stamps ON payment_stamps.payment_id = payments.id WHERE payments.invoice_id = ? ORDER BY payments.created_at DESC", [row.id]);
    invoices.push(parseInvoice(row, paymentRows.map(parsePayment)));
  }

  return invoices;
}

export async function getInvoice(id, ownerId) {
  const safeOwnerId = requireOwnerId(ownerId);
  const row = await get("SELECT * FROM invoices WHERE id = ? AND owner_id = ?", [id, safeOwnerId]);
  if (!row) return null;

  const paymentRows = await all("SELECT payments.*, payment_stamps.id AS stamp_id, payment_stamps.stamp_code, payment_stamps.payment_type AS stamp_payment_type, payment_stamps.payment_date AS stamp_payment_date, payment_stamps.qr_data AS stamp_qr_data FROM payments LEFT JOIN payment_stamps ON payment_stamps.payment_id = payments.id WHERE payments.invoice_id = ? ORDER BY payments.created_at DESC", [id]);
  return parseInvoice(row, paymentRows.map(parsePayment));
}

export async function createInvoice(payload) {
  const ownerId = requireOwnerId(payload.ownerId);
  const id = randomUUID();
  const invoiceNumber = await nextInvoiceNumber(ownerId);
  const createdAt = new Date().toISOString();

  await run(
    `
    INSERT INTO invoices (
      id, owner_id, invoice_number, tenant_name, tenant_email, tenant_phone, property_address, unit,
      rent_month, due_date, rent_amount, additional_charges_json, notes, status, issued_date, created_at, tenant_signature, office_signature
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `,
    [
      id,
      ownerId,
      invoiceNumber,
      payload.tenantName,
      payload.tenantEmail || "",
      payload.tenantPhone || "",
      payload.propertyAddress,
      payload.unit || "",
      payload.rentMonth,
      payload.dueDate,
      Number(payload.rentAmount || 0),
      JSON.stringify(payload.additionalCharges || []),
      payload.notes || "",
      payload.status || "draft",
      todayIso(),
      createdAt,
      payload.tenantSignature || "",
      payload.officeSignature || ""
    ]
  );

  return getInvoice(id, ownerId);
}

export async function updateInvoice(id, patch, ownerId) {
  const safeOwnerId = requireOwnerId(ownerId);
  const current = await getInvoice(id, safeOwnerId);
  if (!current) return null;

  const next = { ...current, ...patch };

  await run(
    `
    UPDATE invoices SET
      tenant_name = ?, tenant_email = ?, tenant_phone = ?, property_address = ?, unit = ?,
      rent_month = ?, due_date = ?, rent_amount = ?, additional_charges_json = ?, notes = ?, status = ?, tenant_signature = ?, office_signature = ?
    WHERE id = ? AND owner_id = ?
  `,
    [
      next.tenantName,
      next.tenantEmail || "",
      next.tenantPhone || "",
      next.propertyAddress,
      next.unit || "",
      next.rentMonth,
      next.dueDate,
      Number(next.rentAmount || 0),
      JSON.stringify(next.additionalCharges || []),
      next.notes || "",
      next.status || "draft",
      next.tenantSignature || "",
      next.officeSignature || "",
      id,
      safeOwnerId
    ]
  );

  return getInvoice(id, safeOwnerId);
}

export async function deleteInvoice(id, ownerId) {
  const safeOwnerId = requireOwnerId(ownerId);
  await run("DELETE FROM payments WHERE invoice_id IN (SELECT id FROM invoices WHERE id = ? AND owner_id = ?)", [
    id,
    safeOwnerId
  ]);
  await run("DELETE FROM invoices WHERE id = ? AND owner_id = ?", [id, safeOwnerId]);
  return true;
}

export async function addPayment(payload) {
  const ownerId = requireOwnerId(payload.ownerId);
  const invoice = await getInvoice(payload.invoiceId, ownerId);
  if (!invoice) return null;

  const id = randomUUID();

  const createdAt = new Date().toISOString();
  await run(
    `
    INSERT INTO payments (id, invoice_id, amount, date, method, reference, notes, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `,
    [
      id,
      payload.invoiceId,
      Number(payload.amount || 0),
      payload.date,
      payload.method,
      payload.reference || "",
      payload.notes || "",
      createdAt
    ]
  );

  const companySettings = await getCompanySettings(ownerId);
  const stampCode = makeStampCode(invoice.invoiceNumber, companySettings);
  const qrData = JSON.stringify({
    invoice: invoice.invoiceNumber,
    tenant: invoice.tenantName,
    amount: invoice.totalDue,
    paymentDate: payload.date,
    paymentType: payload.method,
    stampId: stampCode,
    status: "PAID"
  });
  await run(
    `INSERT INTO payment_stamps (id, invoice_id, payment_id, stamp_code, payment_type, payment_date, qr_data, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [randomUUID(), payload.invoiceId, id, stampCode, payload.method || "Cash", payload.date || todayIso(), qrData, createdAt]
  );

  const updatedInvoice = await getInvoice(payload.invoiceId, ownerId);
  if (updatedInvoice?.status !== "paid") {
    await updateInvoice(payload.invoiceId, { status: updatedInvoice.status === "overdue" ? "overdue" : "sent" }, ownerId);
  }

  return getInvoice(payload.invoiceId, ownerId);
}

export async function deletePayment(id, ownerId) {
  const safeOwnerId = requireOwnerId(ownerId);
  await run("DELETE FROM payment_stamps WHERE payment_id = ?", [id]);
  await run(
    "DELETE FROM payments WHERE id = ? AND invoice_id IN (SELECT id FROM invoices WHERE owner_id = ?)",
    [id, safeOwnerId]
  );
  return true;
}

function makeStampCode(invoiceNumber, companySettings) {
  const prefix = buildingPrefix(companySettings) || String(invoiceNumber || "MMT").replace(/[^A-Z0-9]/gi, "").slice(0, 3).toUpperCase() || "MMT";
  return `${prefix}-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

function defaultCompanySettings(ownerId) {
  return {
    ownerId,
    companyName: "Mahanaz Monsur Tower-1",
    buildingName: "Mahanaz Monsur Tower-1",
    address: "Road-130, House-11/A, Gulshan-1, Dhaka-1212",
    phone: "",
    email: ""
  };
}

function parseCompanySettings(row, ownerId) {
  if (!row) return defaultCompanySettings(ownerId);
  return {
    ownerId: row.owner_id,
    companyName: row.company_name,
    buildingName: row.building_name,
    address: row.address,
    phone: row.phone || "",
    email: row.email || "",
    updatedAt: row.updated_at
  };
}

export async function getCompanySettings(ownerId) {
  const safeOwnerId = requireOwnerId(ownerId);
  const row = await get("SELECT * FROM company_settings WHERE owner_id = ?", [safeOwnerId]);
  return parseCompanySettings(row, safeOwnerId);
}

export async function saveCompanySettings(payload) {
  const ownerId = requireOwnerId(payload.ownerId);
  const current = await getCompanySettings(ownerId);
  const next = { ...current, ...payload };
  await run(
    `INSERT INTO company_settings (owner_id, company_name, building_name, address, phone, email, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(owner_id) DO UPDATE SET
       company_name = excluded.company_name, building_name = excluded.building_name, address = excluded.address,
       phone = excluded.phone, email = excluded.email, updated_at = excluded.updated_at`,
    [ownerId, next.companyName || "", next.buildingName || next.companyName || "", next.address || "", next.phone || "", next.email || "", new Date().toISOString()]
  );
  return getCompanySettings(ownerId);
}


function parseTenant(row) {
  return {
    id: row.id,
    ownerId: row.owner_id,
    name: row.name,
    company: row.company,
    flat: row.flat,
    phone: row.phone,
    email: row.email,
    rentAmount: Number(row.rent_amount || 0),
    notes: row.notes,
    defaultPurpose: row.default_purpose || "Monthly Rent & Service Charge",
    recurringItems: JSON.parse(row.recurring_items_json || "[]"),
    createdAt: row.created_at
  };
}

function parseExpense(row) {
  return {
    id: row.id,
    ownerId: row.owner_id,
    title: row.title,
    category: row.category,
    amount: Number(row.amount || 0),
    month: row.month,
    year: Number(row.year || new Date().getFullYear()),
    date: row.date,
    notes: row.notes,
    defaultPurpose: row.default_purpose || "Monthly Rent & Service Charge",
    recurringItems: JSON.parse(row.recurring_items_json || "[]"),
    createdAt: row.created_at
  };
}

export async function listTenants(ownerId) {
  const safeOwnerId = requireOwnerId(ownerId);
  return (await all("SELECT * FROM tenants WHERE owner_id = ? ORDER BY created_at DESC", [safeOwnerId])).map(parseTenant);
}

export async function createTenant(payload) {
  const ownerId = requireOwnerId(payload.ownerId);
  const id = randomUUID();
  await run(
    `INSERT INTO tenants (id, owner_id, name, company, flat, phone, email, rent_amount, notes, default_purpose, recurring_items_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, ownerId, payload.name || "", payload.company || "", payload.flat || "", payload.phone || "", payload.email || "", Number(payload.rentAmount || 0), payload.notes || "", payload.defaultPurpose || "Monthly Rent & Service Charge", JSON.stringify(payload.recurringItems || []), new Date().toISOString()]
  );
  return (await all("SELECT * FROM tenants WHERE id = ? AND owner_id = ?", [id, ownerId])).map(parseTenant)[0] || null;
}

export async function updateTenant(id, patch, ownerId) {
  const safeOwnerId = requireOwnerId(ownerId);
  const current = (await all("SELECT * FROM tenants WHERE id = ? AND owner_id = ?", [id, safeOwnerId])).map(parseTenant)[0];
  if (!current) return null;
  const next = { ...current, ...patch };
  await run(
    `UPDATE tenants SET name = ?, company = ?, flat = ?, phone = ?, email = ?, rent_amount = ?, notes = ?, default_purpose = ?, recurring_items_json = ? WHERE id = ? AND owner_id = ?`,
    [next.name || "", next.company || "", next.flat || "", next.phone || "", next.email || "", Number(next.rentAmount || 0), next.notes || "", next.defaultPurpose || "Monthly Rent & Service Charge", JSON.stringify(next.recurringItems || []), id, safeOwnerId]
  );
  return (await all("SELECT * FROM tenants WHERE id = ? AND owner_id = ?", [id, safeOwnerId])).map(parseTenant)[0] || null;
}

export async function deleteTenant(id, ownerId) {
  const safeOwnerId = requireOwnerId(ownerId);
  await run("DELETE FROM tenants WHERE id = ? AND owner_id = ?", [id, safeOwnerId]);
  return true;
}

export async function listExpenses(ownerId) {
  const safeOwnerId = requireOwnerId(ownerId);
  return (await all("SELECT * FROM expenses WHERE owner_id = ? ORDER BY created_at DESC", [safeOwnerId])).map(parseExpense);
}

export async function createExpense(payload) {
  const ownerId = requireOwnerId(payload.ownerId);
  const id = randomUUID();
  await run(
    `INSERT INTO expenses (id, owner_id, title, category, amount, month, year, date, notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, ownerId, payload.title || "", payload.category || "Other", Number(payload.amount || 0), payload.month || "", Number(payload.year || new Date().getFullYear()), payload.date || todayIso(), payload.notes || "", new Date().toISOString()]
  );
  return (await all("SELECT * FROM expenses WHERE id = ? AND owner_id = ?", [id, ownerId])).map(parseExpense)[0] || null;
}

export async function updateExpense(id, patch, ownerId) {
  const safeOwnerId = requireOwnerId(ownerId);
  const current = (await all("SELECT * FROM expenses WHERE id = ? AND owner_id = ?", [id, safeOwnerId])).map(parseExpense)[0];
  if (!current) return null;
  const next = { ...current, ...patch };
  await run(
    `UPDATE expenses SET title = ?, category = ?, amount = ?, month = ?, year = ?, date = ?, notes = ? WHERE id = ? AND owner_id = ?`,
    [next.title || "", next.category || "Other", Number(next.amount || 0), next.month || "", Number(next.year || new Date().getFullYear()), next.date || todayIso(), next.notes || "", id, safeOwnerId]
  );
  return (await all("SELECT * FROM expenses WHERE id = ? AND owner_id = ?", [id, safeOwnerId])).map(parseExpense)[0] || null;
}

export async function deleteExpense(id, ownerId) {
  const safeOwnerId = requireOwnerId(ownerId);
  await run("DELETE FROM expenses WHERE id = ? AND owner_id = ?", [id, safeOwnerId]);
  return true;
}
