import { FileText, LayoutDashboard, LogOut, Receipt, Settings as SettingsIcon, Users } from "lucide-react";
import { NavLink } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";

export default function Sidebar() {
  const { user, logout } = useAuth();

  return (
    <aside className="sidebar">
      <div>
        <div className="brand">
          <h1>RentLedger</h1>
          <p>Invoice Management</p>
        </div>

        <nav className="sidebar-nav">
          <NavLink to="/" end>
            <LayoutDashboard size={18} />
            Dashboard
          </NavLink>
          <NavLink to="/invoices">
            <FileText size={18} />
            Invoices
          </NavLink>
          <NavLink to="/tenants">
            <Users size={18} />
            Tenants
          </NavLink>
          <NavLink to="/expenses">
            <Receipt size={18} />
            Expenses
          </NavLink>
          <NavLink to="/settings">
            <SettingsIcon size={18} />
            Settings
          </NavLink>
        </nav>
      </div>

      <div className="sidebar-footer">
        <div>
          <strong>{user?.name || "User"}</strong>
          <span>{user?.email}</span>
        </div>
        <button type="button" className="logout-button" onClick={logout}>
          <LogOut size={18} />
          Sign Out
        </button>
      </div>
    </aside>
  );
}
