import { useState } from "react";
import Button from "../ui/Button.jsx";
import Field from "../ui/Field.jsx";
import Modal from "../ui/Modal.jsx";
import AdditionalCharges from "./AdditionalCharges.jsx";
import { addOneMonthToDate, addOneMonthToLabel, monthInputToLabel } from "../../utils/formatters.js";

export default function GenerateNextMonthModal({ invoice, onClose, onSubmit }) {
  const [form, setForm] = useState({
    rentMonth: addOneMonthToLabel(invoice.rentMonth),
    dueDate: addOneMonthToDate(invoice.dueDate),
    rentAmount: invoice.rentAmount,
    additionalCharges: invoice.additionalCharges?.length ? invoice.additionalCharges : [{ label: "", amount: 0 }],
    notes: invoice.notes || ""
  });

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();

    await onSubmit({
      tenantName: invoice.tenantName,
      tenantEmail: invoice.tenantEmail,
      tenantPhone: invoice.tenantPhone,
      propertyAddress: invoice.propertyAddress,
      unit: invoice.unit,
      rentMonth: monthInputToLabel(form.rentMonth),
      dueDate: form.dueDate,
      rentAmount: Number(form.rentAmount || 0),
      additionalCharges: form.additionalCharges,
      notes: form.notes
    });

    onClose();
  }

  return (
    <Modal
      title="Generate Next Month Invoice"
      subtitle={
        <>
          Creating invoice for <strong>{invoice.tenantName}</strong> at {invoice.propertyAddress}. Adjust any details
          before confirming.
        </>
      }
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="next-month-form">
            Create Invoice
          </Button>
        </>
      }
    >
      <form id="next-month-form" className="modal-form" onSubmit={handleSubmit}>
        <div className="form-grid two">
          <Field label="Rent for the Month of" required>
            <input type="month" value={form.rentMonth} onChange={(event) => update("rentMonth", event.target.value)} required />
          </Field>

          <Field label="Due Date" required>
            <input type="date" value={form.dueDate} onChange={(event) => update("dueDate", event.target.value)} required />
          </Field>
        </div>

        <Field label="Rent Amount" required>
          <input
            type="number"
            min="0"
            step="0.01"
            value={form.rentAmount}
            onChange={(event) => update("rentAmount", event.target.value)}
            required
          />
        </Field>

        <AdditionalCharges charges={form.additionalCharges} onChange={(value) => update("additionalCharges", value)} />

        <Field label="Notes">
          <textarea value={form.notes} onChange={(event) => update("notes", event.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}
