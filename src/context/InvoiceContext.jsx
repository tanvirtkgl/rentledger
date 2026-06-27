import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useAuth } from "./AuthContext.jsx";
import invoiceService from "../services/invoiceService.js";

const InvoiceContext = createContext(null);

export function InvoiceProvider({ children }) {
  const { user } = useAuth();
  const [invoices, setInvoices] = useState([]);
  const [tenants, setTenants] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);

  const refreshInvoices = useCallback(async () => {
    if (!user?.id) {
      setInvoices([]); setTenants([]); setExpenses([]); setLoading(false); return;
    }
    setLoading(true);
    invoiceService.setCurrentUser(user);
    const [invoiceData, tenantData, expenseData] = await Promise.all([
      invoiceService.listInvoices(),
      invoiceService.listTenants(),
      invoiceService.listExpenses()
    ]);
    setInvoices(invoiceData);
    setTenants(tenantData);
    setExpenses(expenseData);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    invoiceService.setCurrentUser(user);
    refreshInvoices();
  }, [user, refreshInvoices]);

  const value = useMemo(() => ({
    invoices, tenants, expenses, loading, refreshInvoices,
    createInvoice: async (payload) => { invoiceService.setCurrentUser(user); const invoice = await invoiceService.createInvoice(payload); await refreshInvoices(); return invoice; },
    updateInvoice: async (id, patch) => { invoiceService.setCurrentUser(user); const invoice = await invoiceService.updateInvoice(id, patch); await refreshInvoices(); return invoice; },
    deleteInvoice: async (id) => { invoiceService.setCurrentUser(user); await invoiceService.deleteInvoice(id); await refreshInvoices(); },
    getInvoice: async (id) => { invoiceService.setCurrentUser(user); return invoiceService.getInvoice(id); },
    addPayment: async (payload) => { invoiceService.setCurrentUser(user); const payment = await invoiceService.addPayment(payload); await refreshInvoices(); return payment; },
    deletePayment: async (id) => { invoiceService.setCurrentUser(user); await invoiceService.deletePayment(id); await refreshInvoices(); },
    downloadPdf: async (invoice) => { invoiceService.setCurrentUser(user); return invoiceService.downloadPdf(invoice); },
    createTenant: async (payload) => { invoiceService.setCurrentUser(user); const tenant = await invoiceService.createTenant(payload); await refreshInvoices(); return tenant; },
    updateTenant: async (id, patch) => { invoiceService.setCurrentUser(user); const tenant = await invoiceService.updateTenant(id, patch); await refreshInvoices(); return tenant; },
    deleteTenant: async (id) => { invoiceService.setCurrentUser(user); await invoiceService.deleteTenant(id); await refreshInvoices(); },
    createExpense: async (payload) => { invoiceService.setCurrentUser(user); const expense = await invoiceService.createExpense(payload); await refreshInvoices(); return expense; },
    updateExpense: async (id, patch) => { invoiceService.setCurrentUser(user); const expense = await invoiceService.updateExpense(id, patch); await refreshInvoices(); return expense; },
    deleteExpense: async (id) => { invoiceService.setCurrentUser(user); await invoiceService.deleteExpense(id); await refreshInvoices(); }
  }), [invoices, tenants, expenses, loading, refreshInvoices, user]);

  return <InvoiceContext.Provider value={value}>{children}</InvoiceContext.Provider>;
}

export function useInvoices() {
  const context = useContext(InvoiceContext);
  if (!context) throw new Error("useInvoices must be used inside InvoiceProvider");
  return context;
}
