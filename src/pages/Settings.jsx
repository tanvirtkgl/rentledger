import { Save } from "lucide-react";
import { useEffect, useState } from "react";
import Button from "../components/ui/Button.jsx";
import Card from "../components/ui/Card.jsx";
import Field from "../components/ui/Field.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import invoiceService from "../services/invoiceService.js";

const defaultForm = {
  companyName: "Mahanaz Monsur Tower-1",
  buildingName: "Mahanaz Monsur Tower-1",
  address: "Road-130, House-11/A, Gulshan-1, Dhaka-1212",
  phone: "",
  email: ""
};

export default function Settings() {
  const { user, userId } = useAuth();
  const [form, setForm] = useState(defaultForm);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    invoiceService.setCurrentUser?.(user);
    invoiceService.getCompanySettings?.().then((data) => {
      if (data) setForm({ ...defaultForm, ...data });
    });
  }, [user]);

  function updateField(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    try {
      const saved = await invoiceService.saveCompanySettings({ ...form, ownerId: userId });
      setForm({ ...defaultForm, ...saved });
      setMessage("Settings saved. New PDFs will use this name and address.");
    } catch (error) {
      setMessage(error?.message || "Could not save settings.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page settings-page">
      <header className="page-header">
        <div>
          <h1>Settings</h1>
          <p>Change company/building information used in Tenant and Office PDF copies.</p>
        </div>
      </header>

      <Card>
        <form className="settings-form" onSubmit={handleSubmit}>
          <Field label="Company Name">
            <input value={form.companyName} onChange={(e) => updateField("companyName", e.target.value)} required />
          </Field>
          <Field label="Building Name">
            <input value={form.buildingName} onChange={(e) => updateField("buildingName", e.target.value)} required />
          </Field>
          <Field label="Address">
            <textarea rows="4" value={form.address} onChange={(e) => updateField("address", e.target.value)} required />
          </Field>
          <div className="form-grid two">
            <Field label="Phone">
              <input value={form.phone} onChange={(e) => updateField("phone", e.target.value)} />
            </Field>
            <Field label="Email">
              <input type="email" value={form.email} onChange={(e) => updateField("email", e.target.value)} />
            </Field>
          </div>
          {message ? <p className="form-message">{message}</p> : null}
          <Button type="submit" disabled={saving}>
            <Save size={18} />
            {saving ? "Saving..." : "Save Settings"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
