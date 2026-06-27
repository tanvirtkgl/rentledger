import { ArrowLeft, Edit2, MoreHorizontal, Plus, Trash2, Users, Wrench, Zap } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import Button from "../components/ui/Button.jsx";
import Card from "../components/ui/Card.jsx";
import Modal from "../components/ui/Modal.jsx";
import { useInvoices } from "../context/InvoiceContext.jsx";
import { currency, humanDate } from "../utils/formatters.js";

const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const categories = [
  { name: "Maintenance", icon: Wrench },
  { name: "Utility", icon: Zap },
  { name: "Salary", icon: Users },
  { name: "Other", icon: MoreHorizontal }
];
const current = new Date();
const blankExpense = { title: "", category: "Maintenance", amount: "", month: months[current.getMonth()], year: current.getFullYear(), date: current.toISOString().slice(0, 10), notes: "" };

export default function Expenses() {
  const { expenses, createExpense, updateExpense, deleteExpense } = useInvoices();
  const [month, setMonth] = useState(months[current.getMonth()]);
  const [year, setYear] = useState(current.getFullYear());
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ ...blankExpense });

  const years = useMemo(() => {
    const values = new Set([current.getFullYear(), Number(year)]);
    expenses.forEach((expense) => values.add(Number(expense.year || current.getFullYear())));
    return [...values].sort((a, b) => b - a);
  }, [expenses, year]);

  const filtered = useMemo(() => expenses.filter((expense) => expense.month === month && Number(expense.year) === Number(year)), [expenses, month, year]);
  const total = filtered.reduce((sum, expense) => sum + Number(expense.amount || 0), 0);
  const totalsByCategory = Object.fromEntries(categories.map((cat) => [cat.name, filtered.filter((e) => e.category === cat.name).reduce((sum, e) => sum + Number(e.amount || 0), 0)]));

  function openModal(expense = null) {
    setEditing(expense);
    setForm(expense ? { ...expense, amount: expense.amount || "" } : { ...blankExpense, month, year });
    setModalOpen(true);
  }

  async function saveExpense(event) {
    event.preventDefault();
    const payload = { ...form, amount: Number(form.amount || 0), year: Number(form.year || year) };
    if (editing) await updateExpense(editing.id, payload);
    else await createExpense(payload);
    setEditing(null); setForm({ ...blankExpense, month, year }); setModalOpen(false);
  }

  async function removeExpense(expense) {
    if (confirm(`Delete ${expense.title}?`)) await deleteExpense(expense.id);
  }

  return (
    <div className="page narrow-expense-page">
      <header className="page-header">
        <div className="form-page-header no-margin"><Link to="/invoices" className="icon-button"><ArrowLeft size={20} /></Link><div><h1>Expense Management</h1><p>Track building costs by month</p></div></div>
        <Button onClick={() => openModal()}><Plus size={18} /> Add Expense</Button>
      </header>

      <section className="expense-controls"><select value={month} onChange={(e) => setMonth(e.target.value)}>{months.map((m) => <option key={m}>{m}</option>)}</select><select value={year} onChange={(e) => setYear(Number(e.target.value))}>{years.map((y) => <option key={y}>{y}</option>)}</select></section>

      <section className="expense-category-grid">
        {categories.map(({ name, icon: Icon }) => <Card key={name} className="expense-category-card"><span className="expense-icon"><Icon size={18} /></span><div><span>{name}</span><strong>{currency(totalsByCategory[name] || 0)}</strong></div></Card>)}
      </section>

      <Card className="expense-list-card">
        <div className="row-between expense-list-title"><h2>Expenses — {month} {year}</h2><p>{filtered.length} entries · Total: <strong>{currency(total)}</strong></p></div>
        {filtered.length === 0 ? <div className="expense-empty"><p>No expenses recorded for {month} {year}.</p><Button variant="secondary" onClick={() => openModal()}><Plus size={17} /> Add First Expense</Button></div> : (
          <div className="expense-table">
            <div className="expense-table-head"><span>Date</span><span>Title</span><span>Category</span><span>Amount</span><span>Actions</span></div>
            {filtered.map((expense) => <div key={expense.id} className="expense-table-row"><span>{humanDate(expense.date)}</span><strong>{expense.title}</strong><span className="flat-pill">{expense.category}</span><strong>{currency(expense.amount)}</strong><div><button className="icon-button" onClick={() => openModal(expense)}><Edit2 size={17} /></button><button className="icon-button" onClick={() => removeExpense(expense)}><Trash2 size={17} /></button></div></div>)}
          </div>
        )}
      </Card>

      {modalOpen ? <Modal title={editing ? "Edit Expense" : "Add Expense"} onClose={() => { setEditing(null); setModalOpen(false); }}>
        <form className="modal-form polished-modal-form" onSubmit={saveExpense}>
          <div className="form-grid two">
            <label className="field">Category
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{categories.map((c) => <option key={c.name}>{c.name}</option>)}</select>
            </label>
            <label className="field">Date
              <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </label>
          </div>
          <label className="field">Description
            <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Generator repair" />
          </label>
          <label className="field">Amount (Tk)
            <input required type="number" min="0" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="0.00" />
          </label>
          <div className="form-grid two">
            <label className="field">Month
              <select value={form.month} onChange={(e) => setForm({ ...form, month: e.target.value })}>{months.map((m) => <option key={m}>{m}</option>)}</select>
            </label>
            <label className="field">Year
              <input required type="number" value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value })} />
            </label>
          </div>
          <label className="field">Notes (optional)
            <input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Any additional details..." />
          </label>
          <div className="form-actions modal-actions-tight"><Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button><Button type="submit">{editing ? "Save Expense" : "Add Expense"}</Button></div>
        </form>
      </Modal> : null}
    </div>
  );
}
