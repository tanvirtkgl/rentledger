import { useState } from "react";
import Button from "../ui/Button.jsx";
import Field from "../ui/Field.jsx";
import Modal from "../ui/Modal.jsx";
import { getBalance } from "../../utils/invoiceMath.js";

export default function RecordPaymentModal({ invoice, onClose, onSubmit }) {
  const [form, setForm] = useState({
    amount: getBalance(invoice).toFixed(2),
    date: new Date().toISOString().slice(0, 10),
    method: "Cash",
    reference: "",
    notes: ""
  });

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    await onSubmit({ ...form, invoiceId: invoice.id });
    onClose();
  }

  return (
    <Modal
      title="Generate Payment Stamp"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="record-payment-form">
            Generate Stamp
          </Button>
        </>
      }
    >
      <form id="record-payment-form" className="modal-form" onSubmit={handleSubmit}>
        <div className="form-grid two">
          <Field label="Amount" required>
            <input
              autoFocus
              type="number"
              min="0"
              step="0.01"
              value={form.amount}
              onChange={(event) => update("amount", event.target.value)}
              required
            />
          </Field>

          <Field label="Date" required>
            <input type="date" value={form.date} onChange={(event) => update("date", event.target.value)} required />
          </Field>
        </div>

        <Field label="Payment Method" required>
          <select value={form.method} onChange={(event) => update("method", event.target.value)} required>
            <option>Cash</option>
            <option>Bank Transfer</option>
            <option>Check</option>
            <option>Card</option>
            <option>Mobile Payment</option>
          </select>
        </Field>

        <Field label="Reference / Transaction No.">
          <input
            value={form.reference}
            onChange={(event) => update("reference", event.target.value)}
            placeholder="Optional reference number"
          />
        </Field>

        <Field label="Notes">
          <textarea value={form.notes} onChange={(event) => update("notes", event.target.value)} placeholder="Payment notes for office copy transaction history" />
        </Field>
      </form>
    </Modal>
  );
}
