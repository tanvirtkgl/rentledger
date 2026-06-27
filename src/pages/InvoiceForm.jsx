import { ArrowLeft } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useState } from "react";
import AdditionalCharges from "../components/invoices/AdditionalCharges.jsx";
import Button from "../components/ui/Button.jsx";
import Card from "../components/ui/Card.jsx";
import Field from "../components/ui/Field.jsx";
import { useInvoices } from "../context/InvoiceContext.jsx";
import { monthInputToLabel } from "../utils/formatters.js";

export default function InvoiceForm() {
  const navigate = useNavigate();
  const { createInvoice } = useInvoices();
  const [form, setForm] = useState({
    tenantName: "",
    tenantEmail: "",
    tenantPhone: "",
    propertyAddress: "",
    unit: "",
    rentMonth: new Date().toISOString().slice(0, 7),
    dueDate: new Date().toISOString().slice(0, 10),
    rentAmount: "",
    additionalCharges: [{ label: "", amount: 0 }],
    notes: "",
    tenantSignature: "",
    officeSignature: ""
  });

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();

    const invoice = await createInvoice({
      ...form,
      rentMonth: monthInputToLabel(form.rentMonth),
      rentAmount: Number(form.rentAmount || 0),
      additionalCharges: form.additionalCharges
        .filter((charge) => charge.label || Number(charge.amount || 0) > 0)
        .map((charge) => ({ label: charge.label, amount: Number(charge.amount || 0) }))
    });

    navigate(`/invoices/${invoice.id}`);
  }

  return (
    <div className="page narrow-page">
      <header className="form-page-header">
        <Link to="/invoices" className="icon-button">
          <ArrowLeft size={20} />
        </Link>
        <div>
          <h1>New Invoice</h1>
          <p>Create a rental invoice</p>
        </div>
      </header>

      <form onSubmit={handleSubmit} className="invoice-form">
        <Card>
          <h2>Tenant Information</h2>
          <div className="form-grid two">
            <Field label="Full Name" required>
              <input value={form.tenantName} onChange={(event) => update("tenantName", event.target.value)} placeholder="John Smith" required />
            </Field>
            <Field label="Email">
              <input type="email" value={form.tenantEmail} onChange={(event) => update("tenantEmail", event.target.value)} placeholder="john@example.com" />
            </Field>
            <Field label="Phone">
              <input value={form.tenantPhone} onChange={(event) => update("tenantPhone", event.target.value)} placeholder="+1 (555) 000-0000" />
            </Field>
          </div>
        </Card>

        <Card>
          <h2>Property Details</h2>
          <div className="form-grid property-grid">
            <Field label="Property Address" required>
              <input value={form.propertyAddress} onChange={(event) => update("propertyAddress", event.target.value)} placeholder="123 Main St, City, State 00000" required />
            </Field>
            <Field label="Unit">
              <input value={form.unit} onChange={(event) => update("unit", event.target.value)} placeholder="Apt 4B" />
            </Field>
          </div>
        </Card>

        <Card>
          <h2>Billing Details</h2>
          <div className="form-grid two">
            <Field label="Rent for the Month of" required>
              <input type="month" value={form.rentMonth} onChange={(event) => update("rentMonth", event.target.value)} required />
            </Field>
            <Field label="Due Date" required>
              <input type="date" value={form.dueDate} onChange={(event) => update("dueDate", event.target.value)} required />
            </Field>
            <Field label="Rent Amount" required>
              <input type="number" min="0" step="0.01" value={form.rentAmount} onChange={(event) => update("rentAmount", event.target.value)} placeholder="0.00" required />
            </Field>
          </div>

          <AdditionalCharges charges={form.additionalCharges} onChange={(value) => update("additionalCharges", value)} />
        </Card>

        <Card>
          <h2>Notes & Signatures</h2>
          <Field label="Notes">
            <textarea value={form.notes} onChange={(event) => update("notes", event.target.value)} placeholder="Any additional notes or instructions..." />
          </Field>
          <div className="form-grid two">
            <Field label="Tenant Signature Name">
              <input value={form.tenantSignature} onChange={(event) => update("tenantSignature", event.target.value)} placeholder="Tenant signature name" />
            </Field>
            <Field label="Office Signature Name">
              <input value={form.officeSignature} onChange={(event) => update("officeSignature", event.target.value)} placeholder="Office signature name" />
            </Field>
          </div>
        </Card>

        <div className="form-actions">
          <Button variant="secondary" onClick={() => navigate("/invoices")}>
            Cancel
          </Button>
          <Button type="submit">Create Invoice</Button>
        </div>
      </form>
    </div>
  );
}
