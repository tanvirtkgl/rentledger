import { ArrowLeft, CheckCircle2, Download, RefreshCw, Send, Trash2 } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import GenerateNextMonthModal from "../components/invoices/GenerateNextMonthModal.jsx";
import RecordPaymentModal from "../components/invoices/RecordPaymentModal.jsx";
import Button from "../components/ui/Button.jsx";
import Card from "../components/ui/Card.jsx";
import StatusBadge from "../components/ui/StatusBadge.jsx";
import { useInvoices } from "../context/InvoiceContext.jsx";
import { currency, humanDate } from "../utils/formatters.js";
import { getBalance, getInvoiceTotal, getPaidTotal, getPercentPaid } from "../utils/invoiceMath.js";

export default function InvoiceDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const {
    getInvoice,
    updateInvoice,
    deleteInvoice,
    addPayment,
    deletePayment,
    createInvoice,
    downloadPdf
  } = useInvoices();

  const [invoice, setInvoice] = useState(null);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [nextMonthOpen, setNextMonthOpen] = useState(false);

  async function loadInvoice() {
    const data = await getInvoice(id);
    setInvoice(data);
  }

  useEffect(() => {
    loadInvoice();
  }, [id]);

  const summary = useMemo(() => {
    if (!invoice) return { total: 0, paid: 0, balance: 0, percent: 0 };
    return {
      total: getInvoiceTotal(invoice),
      paid: getPaidTotal(invoice.payments || []),
      balance: getBalance(invoice),
      percent: getPercentPaid(invoice)
    };
  }, [invoice]);

  if (!invoice) {
    return <div className="page">Loading invoice...</div>;
  }

  async function markStatus(status) {
    const updated = await updateInvoice(invoice.id, { status });
    setInvoice(updated);
  }

  async function handleDelete() {
    if (confirm("Delete this invoice?")) {
      await deleteInvoice(invoice.id);
      navigate("/invoices");
    }
  }

  async function handlePayment(payload) {
    await addPayment(payload);
    await loadInvoice();
  }

  async function handleDeletePayment(paymentId) {
    await deletePayment(paymentId);
    await loadInvoice();
  }

  async function handleCreateNext(payload) {
    const nextInvoice = await createInvoice(payload);
    navigate(`/invoices/${nextInvoice.id}`);
  }

  async function markUnpaid() {
    for (const payment of invoice.payments || []) {
      await deletePayment(payment.id);
    }
    const updated = await updateInvoice(invoice.id, { status: "sent" });
    setInvoice({ ...updated, payments: [] });
  }

  async function handlePdf() {
    const result = await downloadPdf(invoice);
    if (result?.canceled) return;

    if (result?.tenantPath || result?.officePath || result?.combinedPath) {
      alert(
        `PDF files saved successfully:

Tenant Copy:
${result.tenantPath}

Office Copy:
${result.officePath}

Combined PDF:
${result.combinedPath}`
      );
      return;
    }

    if (result?.filePath) {
      alert(`PDF saved:
${result.filePath}`);
    }
  }

  return (
    <div className="page invoice-detail-page">
      <header className="detail-header">
        <Link to="/invoices" className="icon-button">
          <ArrowLeft size={20} />
        </Link>
        <div className="detail-title">
          <h1>
            {invoice.invoiceNumber}
            <StatusBadge status={invoice.status} />
          </h1>
          <p>
            {invoice.tenantName} — {invoice.propertyAddress}
          </p>
        </div>

        <div className="detail-actions">
          {invoice.status === "draft" ? (
            <Button variant="secondary" onClick={() => markStatus("sent")}>
              <Send size={18} />
              Mark Sent
            </Button>
          ) : null}

          {invoice.status !== "overdue" && invoice.status !== "paid" ? (
            <Button variant="secondary" onClick={() => markStatus("overdue")}>
              Mark Overdue
            </Button>
          ) : null}

          {invoice.status === "paid" ? (
            <Button variant="secondary" onClick={markUnpaid}>
              Mark Unpaid
            </Button>
          ) : null}

          <Button variant="secondary" onClick={() => setNextMonthOpen(true)}>
            <RefreshCw size={18} />
            Generate Next Month
          </Button>

          <Button variant="ghost" onClick={handleDelete}>
            <Trash2 size={18} />
            Delete
          </Button>

          <Button variant="secondary" onClick={handlePdf}>
            <Download size={18} />
            Download PDF
          </Button>

          <Button onClick={() => setPaymentOpen(true)}>
            Generate Stamp
          </Button>
        </div>
      </header>

      <div className="detail-grid">
        <div className="detail-left">
          <Card>
            <h2>Invoice Details</h2>
            <div className="invoice-info-grid">
              <div>
                <span>Tenant</span>
                <strong>{invoice.tenantName}</strong>
                <p>{invoice.tenantEmail}</p>
                <p>{invoice.tenantPhone}</p>
              </div>
              <div>
                <span>Rent for the Month of</span>
                <strong>{invoice.rentMonth}</strong>
                <span>Due Date</span>
                <strong>{humanDate(invoice.dueDate)}</strong>
                <span>Issued</span>
                <strong>{humanDate(invoice.issuedDate)}</strong>
              </div>
              <div>
                <span>Property</span>
                <strong>{invoice.propertyAddress}</strong>
                <p>{invoice.unit}</p>
              </div>
            </div>
          </Card>

          <Card>
            <h2>Charges</h2>
            <div className="charge-summary">
              <div>
                <span>Monthly Rent</span>
                <strong>{currency(invoice.rentAmount)}</strong>
              </div>
              {(invoice.additionalCharges || []).map((charge, index) => (
                <div key={index}>
                  <span>{charge.label}</span>
                  <strong>{currency(charge.amount)}</strong>
                </div>
              ))}
              <div className="charge-total">
                <span>Total Due</span>
                <strong>{currency(summary.total)}</strong>
              </div>
            </div>
          </Card>

          <Card>
            <h2>Notes</h2>
            <p className="notes-text">{invoice.notes || "No notes added."}</p>
          </Card>
        </div>

        <aside className="detail-right">
          <Card>
            <h2>Payment Summary</h2>
            <div className="payment-summary">
              <div>
                <span>Total Due</span>
                <strong>{currency(summary.total)}</strong>
              </div>
              <div>
                <span>Total Paid</span>
                <strong className="paid-text">{currency(summary.paid)}</strong>
              </div>
              <hr />
              <div>
                <strong>Balance</strong>
                <strong className={summary.balance > 0 ? "balance-text" : "paid-text"}>{currency(summary.balance)}</strong>
              </div>
              <div className="progress-bar">
                <div style={{ width: `${summary.percent}%` }} />
              </div>
              <p>{summary.percent}% paid</p>
              {summary.balance === 0 ? (
                <div className="fully-paid">
                  <CheckCircle2 size={18} />
                  Fully Paid
                </div>
              ) : null}
            </div>
          </Card>

          <Card>
            <div className="row-between">
              <h2>Payments</h2>
              {summary.balance > 0 ? (
                <Button size="sm" onClick={() => setPaymentOpen(true)}>
                  + Record Payment
                </Button>
              ) : null}
            </div>

            {invoice.payments?.length ? (
              <div className="payment-list">
                {invoice.payments.map((payment) => (
                  <div key={payment.id} className="payment-row">
                    <div>
                      <strong>{currency(payment.amount)}</strong>
                      <span>
                        {payment.method} · {humanDate(payment.date)}{payment.reference ? ` · Ref: ${payment.reference}` : ""}
                      </span>
                    </div>
                    <button type="button" className="icon-button" onClick={() => handleDeletePayment(payment.id)}>
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="no-payments">
                <p>No payments recorded yet</p>
                <Button onClick={() => setPaymentOpen(true)}>+ Record Payment</Button>
              </div>
            )}
          </Card>
        </aside>
      </div>

      {paymentOpen ? <RecordPaymentModal invoice={invoice} onClose={() => setPaymentOpen(false)} onSubmit={handlePayment} /> : null}
      {nextMonthOpen ? (
        <GenerateNextMonthModal invoice={invoice} onClose={() => setNextMonthOpen(false)} onSubmit={handleCreateNext} />
      ) : null}
    </div>
  );
}
