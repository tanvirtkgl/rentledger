export function getChargesTotal(charges = []) {
  return charges.reduce((sum, charge) => sum + Number(charge.amount || 0), 0);
}

export function getInvoiceTotal(invoice) {
  return Number(invoice?.rentAmount || 0) + getChargesTotal(invoice?.additionalCharges || []);
}

export function getPaidTotal(payments = []) {
  return payments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
}

export function getBalance(invoice) {
  return Math.max(0, getInvoiceTotal(invoice) - getPaidTotal(invoice?.payments || []));
}

export function getPercentPaid(invoice) {
  const total = getInvoiceTotal(invoice);
  if (!total) return 0;
  return Math.min(100, Math.round((getPaidTotal(invoice?.payments || []) / total) * 100));
}
