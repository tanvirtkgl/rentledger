import { Edit2, Plus, Search, Trash2, Users } from "lucide-react";
import { useMemo, useState } from "react";
import Button from "../components/ui/Button.jsx";
import Card from "../components/ui/Card.jsx";
import EmptyState from "../components/ui/EmptyState.jsx";
import Modal from "../components/ui/Modal.jsx";
import { useInvoices } from "../context/InvoiceContext.jsx";
import { currency } from "../utils/formatters.js";

const blankItem = { label: "", amount: "" };
const blankTenant = { name: "", company: "", flat: "", phone: "", email: "", rentAmount: "", defaultPurpose: "Monthly Rent & Service Charge", recurringItems: [{ ...blankItem }], notes: "" };

export default function Tenants() {
  const { tenants, invoices, createTenant, updateTenant, deleteTenant } = useInvoices();
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(blankTenant);

  const filtered = useMemo(() => tenants.filter((tenant) =>
    `${tenant.name} ${tenant.company} ${tenant.flat} ${tenant.phone} ${tenant.email}`.toLowerCase().includes(search.toLowerCase())
  ), [tenants, search]);

  const tenantStats = (tenant) => {
    const related = invoices.filter((invoice) =>
      String(invoice.tenantName || "").toLowerCase() === String(tenant.name || tenant.company || "").toLowerCase() ||
      String(invoice.unit || "").toLowerCase() === String(tenant.flat || "").toLowerCase()
    );
    return { invoices: related.length, billed: related.reduce((sum, invoice) => sum + Number(invoice.totalDue || 0), 0) };
  };

  function openModal(tenant = null) {
    setEditing(tenant);
    setForm(tenant ? { ...tenant, rentAmount: tenant.rentAmount || "", defaultPurpose: tenant.defaultPurpose || "Monthly Rent & Service Charge", recurringItems: tenant.recurringItems?.length ? tenant.recurringItems.map((item) => ({ label: item.label || item.description || "", amount: item.amount || "" })) : [{ label: "Monthly Rent", amount: tenant.rentAmount || "" }] } : { ...blankTenant, recurringItems: [{ ...blankItem }] });
    setModalOpen(true);
  }

  async function saveTenant(event) {
    event.preventDefault();
    const recurringItems = (form.recurringItems || []).filter((item) => item.label || item.amount).map((item) => ({ label: item.label, amount: Number(item.amount || 0) }));
    const payload = { ...form, recurringItems, rentAmount: recurringItems.reduce((sum, item) => sum + Number(item.amount || 0), 0) || Number(form.rentAmount || 0) };
    if (editing) await updateTenant(editing.id, payload);
    else await createTenant(payload);
    setEditing(null); setForm({ ...blankTenant, recurringItems: [{ ...blankItem }] }); setModalOpen(false);
  }

  async function removeTenant(event, tenant) {
    event.stopPropagation();
    if (confirm(`Delete ${tenant.name || tenant.company}?`)) await deleteTenant(tenant.id);
  }

  return (
    <div className="page">
      <header className="page-header">
        <div><h1>Manage Tenants</h1><p>{tenants.length} tenants saved for this building</p></div>
        <Button onClick={() => openModal()}><Plus size={18} /> Add Tenant</Button>
      </header>

      <section className="filters one-filter">
        <div className="search-box"><Search size={20} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search tenant, company, flat or phone..." /></div>
      </section>

      {filtered.length === 0 ? <EmptyState icon={<Users size={32} />} title="No tenants found" message="Add tenants with flat, contact and rent information." action={<Button onClick={() => openModal()}>Add First Tenant</Button>} /> : (
        <div className="tenant-grid">
          {filtered.map((tenant) => {
            const stats = tenantStats(tenant);
            return <Card key={tenant.id} className="tenant-card">
              <div className="row-between tenant-card-head">
                <div><h2>{tenant.name || tenant.company}</h2><p>{tenant.company && tenant.name ? tenant.company : "Tenant"}</p></div>
                <span className="flat-pill">{tenant.flat || "No flat"}</span>
              </div>
              <div className="tenant-meta"><span>Phone</span><strong>{tenant.phone || "-"}</strong><span>Email</span><strong>{tenant.email || "-"}</strong><span>Monthly Rent</span><strong>{currency(tenant.rentAmount || 0)}</strong></div>
              <div className="tenant-stats"><div><span>Invoices</span><strong>{stats.invoices}</strong></div><div><span>Total Billed</span><strong>{currency(stats.billed)}</strong></div></div>
              {tenant.notes ? <p className="tenant-notes">{tenant.notes}</p> : null}
              <div className="tenant-actions"><button className="icon-button" onClick={() => openModal(tenant)}><Edit2 size={17} /></button><button className="icon-button" onClick={(e) => removeTenant(e, tenant)}><Trash2 size={17} /></button></div>
            </Card>;
          })}
        </div>
      )}

      {modalOpen ? <Modal title={editing ? "Edit Tenant" : "Add New Tenant"} onClose={() => { setEditing(null); setForm({ ...blankTenant, recurringItems: [{ ...blankItem }] }); setModalOpen(false); }}>
        <form className="modal-form polished-modal-form tenant-modal-form" onSubmit={saveTenant}>
          <div className="form-grid two">
            <label className="field">Company / Tenant Name *
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. ABC Ltd." />
            </label>
            <label className="field">Flat No. *
              <input required value={form.flat} onChange={(e) => setForm({ ...form, flat: e.target.value })} placeholder="e.g. A-101" />
            </label>
          </div>
          <label className="field">Default Purpose
            <input value={form.defaultPurpose} onChange={(e) => setForm({ ...form, defaultPurpose: e.target.value })} placeholder="e.g. Monthly Rent & Service Charge" />
          </label>
          <div className="recurring-section">
            <label className="field-label">Recurring Invoice Items</label>
            {(form.recurringItems || []).map((item, index) => (
              <div className="recurring-row" key={index}>
                <input value={item.label} onChange={(e) => { const items = [...(form.recurringItems || [])]; items[index] = { ...items[index], label: e.target.value }; setForm({ ...form, recurringItems: items }); }} placeholder="Description" />
                <input type="number" min="0" step="0.01" value={item.amount} onChange={(e) => { const items = [...(form.recurringItems || [])]; items[index] = { ...items[index], amount: e.target.value }; setForm({ ...form, recurringItems: items }); }} placeholder="Amount" />
              </div>
            ))}
            <Button type="button" variant="secondary" onClick={() => setForm({ ...form, recurringItems: [...(form.recurringItems || []), { ...blankItem }] })}><Plus size={17} /> Add Item</Button>
          </div>
          <label className="field">Notes (optional)
            <textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Any notes to include by default on invoices for this tenant..." />
          </label>
          <div className="monthly-total-box"><strong>Monthly Total</strong><strong>{currency((form.recurringItems || []).reduce((sum, item) => sum + Number(item.amount || 0), 0))}</strong></div>
          <div className="form-actions modal-actions-tight"><Button type="button" variant="secondary" onClick={() => { setEditing(null); setForm({ ...blankTenant, recurringItems: [{ ...blankItem }] }); setModalOpen(false); }}>Cancel</Button><Button type="submit">{editing ? "Save Tenant" : "Add Tenant"}</Button></div>
        </form>
      </Modal> : null}
    </div>
  );
}
