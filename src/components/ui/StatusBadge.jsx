const labels = {
  draft: "Draft",
  sent: "Sent",
  paid: "Paid",
  overdue: "Overdue"
};

export default function StatusBadge({ status }) {
  return <span className={`status-badge status-${status}`}>{labels[status] || status}</span>;
}
