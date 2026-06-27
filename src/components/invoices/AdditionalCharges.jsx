import { Plus, Trash2 } from "lucide-react";
import Button from "../ui/Button.jsx";
import Field from "../ui/Field.jsx";

export default function AdditionalCharges({ charges, onChange }) {
  function updateCharge(index, patch) {
    onChange(charges.map((charge, itemIndex) => (itemIndex === index ? { ...charge, ...patch } : charge)));
  }

  function addCharge() {
    onChange([...charges, { label: "", amount: 0 }]);
  }

  function removeCharge(index) {
    onChange(charges.filter((_, itemIndex) => itemIndex !== index));
  }

  return (
    <div className="additional-charges">
      <div className="row-between">
        <h3>Additional Charges</h3>
        <Button variant="ghost" size="sm" onClick={addCharge}>
          <Plus size={18} />
          Add
        </Button>
      </div>

      {charges.map((charge, index) => (
        <div className="charge-row" key={index}>
          <Field label={index === 0 ? "" : ""}>
            <input
              value={charge.label}
              onChange={(event) => updateCharge(index, { label: event.target.value })}
              placeholder="e.g. Utilities, Parking"
            />
          </Field>
          <Field label={index === 0 ? "" : ""}>
            <input
              type="number"
              min="0"
              step="0.01"
              value={charge.amount}
              onChange={(event) => updateCharge(index, { amount: event.target.value })}
              placeholder="0"
            />
          </Field>
          <button type="button" className="icon-button" onClick={() => removeCharge(index)}>
            <Trash2 size={18} />
          </button>
        </div>
      ))}
    </div>
  );
}
