import { Building2, CalendarDays, CheckCircle2, CreditCard, Eye, FileText, Plus, Receipt, Search, Trash2, Users } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../context/AuthContext.jsx";
import { useInvoices } from "../context/InvoiceContext.jsx";
import invoiceService from "../services/invoiceService.js";
import { currency, humanDate } from "../utils/formatters.js";
import { getBalance, getInvoiceTotal, getPaidTotal } from "../utils/invoiceMath.js";

const defaultSettings = {
  buildingName: "Mahanaz Monsur Tower-1",
  companyName: "Mahanaz Monsur Tower-1",
  address: "Invoice Management System"
};

function shortDate(value) {
  if (!value) return "";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "2-digit" });
}

function monthOnly(value) {
  if (!value) return "";
  return String(value).split(" ")[0];
}

function invoiceStatus(invoice) {
  const total = getInvoiceTotal(invoice);
  const paid = getPaidTotal(invoice.payments || []);
  const balance = getBalance(invoice);
  if (balance <= 0 && total > 0) return { label: "Paid", className: "paid" };
  if (paid > 0) return { label: "Partial", className: "partial" };
  return { label: "Pending", className: "pending" };
}

function tenantName(invoice) {
  return invoice.tenantName || invoice.companyName || "Unknown";
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { invoices, tenants, deleteInvoice } = useInvoices();
  const [settings, setSettings] = useState(defaultSettings);
  const [search, setSearch] = useState("");

  useEffect(() => {
    let active = true;
    invoiceService.setCurrentUser?.(user);
    invoiceService.getCompanySettings?.().then((data) => {
      if (active && data) setSettings({ ...defaultSettings, ...data });
    }).catch(() => {});
    return () => { active = false; };
  }, [user]);

  const summary = useMemo(() => {
    const collectedByTenant = new Map();
    const dueByTenant = new Map();

    invoices.forEach((invoice) => {
      const name = tenantName(invoice);
      const paid = getPaidTotal(invoice.payments || []);
      const due = getBalance(invoice);
      collectedByTenant.set(name, (collectedByTenant.get(name) || 0) + paid);
      dueByTenant.set(name, (dueByTenant.get(name) || 0) + due);
    });

    const toRows = (map, includeZero = false) => [...map.entries()]
      .filter(([, amount]) => includeZero || Number(amount) > 0)
      .sort((a, b) => Number(b[1]) - Number(a[1]))
      .slice(0, 5)
      .map(([name, amount]) => ({ name, amount }));

    return {
      issued: invoices.length,
      totalAmount: invoices.reduce((sum, invoice) => sum + getInvoiceTotal(invoice), 0),
      collected: invoices.reduce((sum, invoice) => sum + getPaidTotal(invoice.payments || []), 0),
      due: invoices.reduce((sum, invoice) => sum + getBalance(invoice), 0),
      activeTenants: tenants.length || new Set(invoices.map(tenantName)).size,
      collectedRows: toRows(collectedByTenant, true),
      dueRows: toRows(dueByTenant)
    };
  }, [invoices, tenants]);

  const filteredInvoices = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return invoices;
    return invoices.filter((invoice) => {
      const text = `${invoice.invoiceNumber} ${tenantName(invoice)} ${invoice.propertyAddress || ""} ${invoice.unit || ""} ${invoice.month || ""}`.toLowerCase();
      return text.includes(query);
    });
  }, [invoices, search]);

  async function handleDelete(event, invoiceId) {
    event.stopPropagation();
    if (confirm("Delete this invoice?")) await deleteInvoice(invoiceId);
  }

  const buildingTitle = settings.buildingName || settings.companyName || defaultSettings.buildingName;
  const buildingAddress = settings.address || "Invoice Management System";

  return (
    <div className="tower-dashboard">
      <section className="tower-hero">
        <div className="tower-hero-inner">
          <Building2 size={28} />
          <div>
            <h1>{buildingTitle}</h1>
            <p>{buildingAddress}</p>
          </div>
        </div>
      </section>

      <section className="tower-summary-wrap">
        <div className="tower-summary-grid">
          <div className="tower-card neutral-card">
            <div className="tower-card-inline">
              <span className="round-icon blue-soft"><FileText size={20} /></span>
              <div>
                <span className="tower-label">Issued</span>
                <strong>{currency(summary.totalAmount)}</strong>
                <p>{summary.issued} invoices</p>
              </div>
            </div>
          </div>

          <div className="tower-card collected-card">
            <div className="tower-card-heading"><CheckCircle2 size={17} /> Collected</div>
            <strong className="tower-money">{currency(summary.collected)}</strong>
            <div className="mini-list">
              {summary.collectedRows.length ? summary.collectedRows.map((row) => (
                <div key={row.name}><span>{row.name}</span><b>{currency(row.amount)}</b></div>
              )) : <p>No collections yet</p>}
            </div>
          </div>

          <div className="tower-card due-card">
            <div className="tower-card-heading"><CreditCard size={17} /> Balance Due</div>
            <strong className="tower-money">{currency(summary.due)}</strong>
            <div className="mini-list">
              {summary.dueRows.length ? summary.dueRows.map((row) => (
                <div key={row.name}><span>{row.name}</span><b>{currency(row.amount)}</b></div>
              )) : <p>No balance due</p>}
            </div>
          </div>

          <div className="tower-card neutral-card">
            <div className="tower-card-inline">
              <span className="round-icon blue-soft"><Users size={22} /></span>
              <div>
                <span className="tower-label">Tenants</span>
                <strong>{summary.activeTenants}</strong>
                <p>active tenants</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="tower-actions-area">
        <div className="tower-actions-row">
          <div className="tower-search">
            <Search size={18} />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by name, invoice # or flat..." />
          </div>
          <Link to="/tenants" className="tower-action-btn"><Users size={17} />Manage Tenants</Link>
          <Link to="/expenses" className="tower-action-btn"><Receipt size={17} />Expenses</Link>
          <Link to="/invoices/new" className="tower-action-btn"><CalendarDays size={17} />Generate Monthly</Link>
        </div>
        <Link to="/invoices/new" className="tower-new-btn"><Plus size={18} />New Invoice</Link>
      </section>

      <section className="tower-table">
        <div className="tower-table-head">
          <span>Invoice #</span><span>Company / Tenant</span><span>Flat</span><span>Month</span><span>Date</span><span>Amount</span><span>Due</span><span>Status</span><span>Actions</span>
        </div>
        {filteredInvoices.length === 0 ? (
          <div className="tower-empty">No invoices found.</div>
        ) : filteredInvoices.map((invoice) => {
          const status = invoiceStatus(invoice);
          const balance = getBalance(invoice);
          return (
            <div key={invoice.id} className="tower-table-row" onClick={() => navigate(`/invoices/${invoice.id}`)}>
              <strong className="invoice-link">{invoice.invoiceNumber}</strong>
              <span>{tenantName(invoice)}</span>
              <span><b className="flat-pill">{invoice.unit || invoice.propertyAddress || "-"}</b></span>
              <span className="muted-cell">{monthOnly(invoice.month)}</span>
              <span className="muted-cell">{shortDate(invoice.issueDate || invoice.dueDate)}</span>
              <strong>{currency(getInvoiceTotal(invoice))}</strong>
              <span className={balance > 0 ? "due-amount" : "paid-dash"}>{balance > 0 ? currency(balance) : "—"}</span>
              <span><b className={`tower-status ${status.className}`}>{status.label}</b></span>
              <span className="tower-action-icons">
                <button title="Payment details" type="button" onClick={(event) => { event.stopPropagation(); navigate(`/invoices/${invoice.id}`); }}><Receipt size={16} /></button>
                <button title="View invoice" type="button" onClick={(event) => { event.stopPropagation(); navigate(`/invoices/${invoice.id}`); }}><Eye size={16} /></button>
                <button title="Delete invoice" type="button" onClick={(event) => handleDelete(event, invoice.id)}><Trash2 size={16} /></button>
              </span>
            </div>
          );
        })}
      </section>
    </div>
  );
}
