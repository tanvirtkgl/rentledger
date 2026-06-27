import { CalendarDays, FileText, Plus, Receipt, Search, Trash2, Users } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useMemo, useState } from "react";
import Button from "../components/ui/Button.jsx";
import EmptyState from "../components/ui/EmptyState.jsx";
import StatusBadge from "../components/ui/StatusBadge.jsx";
import { useInvoices } from "../context/InvoiceContext.jsx";
import { currency, humanDate } from "../utils/formatters.js";

export default function Invoices() {
  const navigate = useNavigate();
  const { invoices, tenants, deleteInvoice } = useInvoices();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");

  const filtered = useMemo(() => {
    return invoices.filter((invoice) => {
      const searchText = `${invoice.invoiceNumber} ${invoice.tenantName} ${invoice.propertyAddress}`.toLowerCase();
      const matchesSearch = searchText.includes(search.toLowerCase());
      const matchesStatus = status === "all" || invoice.status === status;
      return matchesSearch && matchesStatus;
    });
  }, [invoices, search, status]);

  async function handleDelete(event, invoiceId) {
    event.stopPropagation();
    if (confirm("Delete this invoice?")) {
      await deleteInvoice(invoiceId);
    }
  }

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Invoices</h1>
          <p>{invoices.length} total invoices · {tenants.length} tenants</p>
        </div>
        <div className="quick-actions">
          <Link to="/tenants" className="btn btn-secondary"><Users size={18} /> Manage Tenants</Link>
          <Link to="/expenses" className="btn btn-secondary"><Receipt size={18} /> Expenses</Link>
          <Link to="/invoices/new" className="btn btn-secondary"><CalendarDays size={18} /> Generate Monthly</Link>
          <Link to="/invoices/new" className="btn btn-primary"><Plus size={18} /> New Invoice</Link>
        </div>
      </header>

      <section className="filters">
        <div className="search-box">
          <Search size={20} />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search invoices..." />
        </div>

        <select value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="all">All Statuses</option>
          <option value="draft">Draft</option>
          <option value="sent">Sent</option>
          <option value="paid">Paid</option>
          <option value="overdue">Overdue</option>
        </select>
      </section>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<FileText size={32} />}
          title="No invoices found"
          message="Create your first rental invoice to get started"
          action={
            <Button onClick={() => navigate("/invoices/new")}>
              Create Invoice
            </Button>
          }
        />
      ) : (
        <div className="invoice-table">
          <div className="invoice-table-head">
            <span>Invoice / Tenant</span>
            <span>Property</span>
            <span>Amount</span>
            <span>Status</span>
            <span />
          </div>

          {filtered.map((invoice) => (
            <div key={invoice.id} className="invoice-table-row" onClick={() => navigate(`/invoices/${invoice.id}`)}>
              <div>
                <strong>{invoice.invoiceNumber}</strong>
                <span>{invoice.tenantName}</span>
              </div>
              <div>
                <strong>{invoice.propertyAddress}</strong>
                <span>{invoice.unit}</span>
              </div>
              <div>
                <strong>{currency(invoice.totalDue)}</strong>
                <span>Due: {humanDate(invoice.dueDate)}</span>
              </div>
              <div>
                <StatusBadge status={invoice.status} />
              </div>
              <button type="button" className="icon-button" onClick={(event) => handleDelete(event, invoice.id)}>
                <Trash2 size={18} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
