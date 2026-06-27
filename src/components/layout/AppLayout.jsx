import { useLocation } from "react-router-dom";
import Sidebar from "./Sidebar.jsx";

export default function AppLayout({ children }) {
  const location = useLocation();
  const isDashboard = location.pathname === "/";

  return (
    <div className={`app-shell ${isDashboard ? "dashboard-shell" : ""}`}>
      {!isDashboard ? <Sidebar /> : null}
      <main className="main-content">
        <div className="main-content-inner">{children}</div>
        {!isDashboard ? <footer className="developer-footer">Built in Tariqul Ilslam Tanvir-1, designed by Tariqul Islam Tanvir for marketing</footer> : null}
      </main>
    </div>
  );
}
