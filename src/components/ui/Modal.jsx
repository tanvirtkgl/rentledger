import { X } from "lucide-react";

export default function Modal({ title, subtitle, onClose, children, footer }) {
  return (
    <div className="modal-backdrop">
      <div className="modal-card">
        <button type="button" className="modal-close" onClick={onClose}>
          <X size={20} />
        </button>
        <div className="modal-header">
          <h2>{title}</h2>
          {subtitle ? <p>{subtitle}</p> : null}
        </div>
        <div className="modal-body">{children}</div>
        {footer ? <div className="modal-footer">{footer}</div> : null}
      </div>
    </div>
  );
}
