import React, { useCallback, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  FileText,
  Flag,
  FolderOpen,
  HelpCircle,
  History,
  Loader2,
  Lock,
  Minus,
  PenTool,
  Plus,
  RefreshCw,
  Search,
  Send,
  Share2,
  ShieldCheck,
  Sparkles,
  Tags,
  Target,
  Trash2,
  Type,
  Upload,
  UserPlus,
  Wand2,
  Users,
  Calendar,
  MapPin,
  Scale,
  Vote,
  FileJson,
  BarChart2,
  ChevronDown,
  ChevronUp,
  Database,
  Zap,
  RotateCcw,
  X,
  Bell,
  Bot,
  ClipboardList,
  Globe,
  Image,
  LayoutDashboard,
  Mail,
  Megaphone,
  Menu,
  Newspaper,
  Radio,
  Rocket,
  Rss,
  Settings,
  ShieldAlert,
  Smartphone,
  TrendingUp,
} from "lucide-react";
import "./admin-cms-2.0.css";

/* ============================================================
   CMS 2.0 — REUSABLE INTERACTION COMPONENTS
   Premium confirmation, progress, success, error, warning,
   toast, notification centre, empty/loading states.
   ============================================================ */

type Variant = "success" | "error" | "warning" | "info";

const variantStyle: Record<Variant, { border: string; iconBg: string; iconColor: string; text: string }> = {
  success: { border: "border-[#15803d]", iconBg: "bg-[#ecfdf5]", iconColor: "text-[#15803d]", text: "text-[#15803d]" },
  error:   { border: "border-[#dc2626]", iconBg: "bg-[#fef2f2]", iconColor: "text-[#dc2626]", text: "text-[#dc2626]" },
  warning: { border: "border-[#b45309]", iconBg: "bg-[#fbfbeb]", iconColor: "text-[#b45309]", text: "text-[#b45309]" },
  info:    { border: "border-[#2563eb]", iconBg: "bg-[#eff6ff]", iconColor: "text-[#2563eb]", text: "text-[#2563eb]" },
};

const VariantIcon: Record<Variant, React.ElementType> = {
  success: CheckCircle2,
  error: AlertTriangle,
  warning: Flag,
  info: HelpCircle,
};

/* ---------------- Toast ---------------- */

export interface CmsToastProps {
  message: string;
  variant?: Variant;
  onDismiss?: () => void;
  duration?: number;
}

export const CmsToast: React.FC<CmsToastProps> = ({
  message,
  variant = "info",
  onDismiss,
  duration = 4500,
}) => {
  const { border, iconBg, iconColor, text } = variantStyle[variant];
  const Icon = VariantIcon[variant];
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useCallback(() => {
    timer.current = setTimeout(() => onDismiss?.(), duration);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div
      className="cms2-toast animate-in fade-in slide-in-from-right-4 duration-200"
      role="alert"
      aria-live="polite"
    >
      <div className={`cms2-toast rounded-lg border border-slate-200 shadow-lg ${border} pointer-events-auto flex items-center gap-3 px-4 py-3 min-w-[320px]`}>
        <div className={`flex-shrink-0 w-8 h-8 rounded-full ${iconBg} flex items-center justify-center`}>
          <Icon size={16} className={iconColor} />
        </div>
        <p className="text-sm font-medium text-slate-900 leading-tight">{message}</p>
        <button
          type="button"
          onClick={() => { clearTimeout(timer.current); onDismiss?.(); }}
          className="ml-auto p-1 rounded hover:bg-slate-100 text-slate-400"
          aria-label="Dismiss"
        >
          <X size={14} className="shrink-0" />
        </button>
      </div>
    </div>
  );
};

export interface CmsToastContainerProps {}
export const CmsToastContainer: React.FC<CmsToastContainerProps> = () => null; // toasts are rendered inline by consumers

/* ---------------- Confirm Dialog ---------------- */

export interface CmsConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: Variant;
  confirmDisabled?: boolean;
  loading?: boolean;
}

export const CmsConfirmDialog: React.FC<CmsConfirmDialogProps> = ({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "warning",
  confirmDisabled = false,
  loading = false,
}) => {
  if (!open) return null;
  const { border, iconBg, iconColor, text } = variantStyle[variant];
  const Icon = VariantIcon[variant];

  const handleConfirm = async () => {
    await onConfirm();
    onClose();
  };

  return (
    <div className="cms2-modal-overlay" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="cms2-modal max-w-md p-0 flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="cms2-modal-header bg-white border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2">
            <div className={`w-8 h-8 rounded-full ${iconBg} flex items-center justify-center`}>
              <Icon size={16} className={iconColor} />
            </div>
            <h3 className="cms2-modal-title font-bold text-slate-900">{title}</h3>
          </div>
          <button type="button" onClick={onClose} className="cms2-modal-close" aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="cms2-modal-body px-6 py-4">
          {description && <p className="text-sm text-slate-600 leading-relaxed">{description}</p>}
        </div>
        <div className="cms2-modal-footer px-6 py-3 bg-slate-50 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="cms2-btn cms2-btn-outline text-sm font-semibold px-4 py-2"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={confirmDisabled || loading}
            className={`cms2-btn cms2-btn-primary text-sm font-semibold px-4 py-2 ${loading ? "opacity-70 cursor-not-allowed" : ""}`}
          >
            {loading ? <Loader2 size={14} className="mr-2 animate-spin" /> : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

/* ---------------- Delete Dialog ---------------- */

export interface CmsDeleteDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  articleTitle?: string;
  thumbnail?: string;
  permanent?: boolean;
  loading?: boolean;
}

export const CmsDeleteDialog: React.FC<CmsDeleteDialogProps> = ({
  open,
  onClose,
  onConfirm,
  articleTitle,
  thumbnail,
  permanent = false,
  loading = false,
}) => {
  if (!open) return null;
  const kind = permanent ? "Permanent Delete" : "Move to Trash";
  const headline = permanent
    ? `Permanently delete "${articleTitle || "this article"}"?`
    : `Move "${articleTitle || "this article"}" to Trash?`;
  const explain = permanent
    ? "This cannot be undone. The article will be removed from the newsroom and the database for good. Media files already uploaded to R2 are not deleted by this action."
    : "The article will be moved to Trash and removed from the active queue. It can be restored or permanently deleted later from Trash.";

  const [typed, setTyped] = useState("");
  const [typedError, setTypedError] = useState(false);

  const handleConfirm = async () => {
    if (permanent && typed !== "DELETE") {
      setTypedError(true);
      return;
    }
    setTypedError(false);
    await onConfirm();
    onClose();
  };

  return (
    <div className="cms2-modal-overlay" role="dialog" aria-modal="true" aria-label={kind} onClick={onClose}>
      <div className="cms2-modal max-w-md p-0 flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="cms2-modal-header bg-white border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-[#fef2f2] flex items-center justify-center">
              <Trash2 size={16} className="text-[#dc2626]" />
            </div>
            <h3 className="cms2-modal-title font-bold text-slate-900">{kind}</h3>
          </div>
          <button type="button" onClick={onClose} className="cms2-modal-close" aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="cms2-modal-body px-6 py-4">
          <div className="cms2-delete-confirm">
            <div className="flex gap-3">
              {thumbnail ? (
                <img src={thumbnail} alt={articleTitle || ""} className="w-16 h-16 rounded-lg object-cover border border-slate-200 bg-slate-50" />
              ) : (
                <div className="cms2-image-thumb-missing w-16 h-16" aria-hidden="true">
                  <FileText size={16} />
                </div>
              )}
              <div className="flex-1">
                <p className="cms2-delete-confirm-text font-semibold text-slate-900">{headline}</p>
                <p className="cms2-delete-confirm-text text-xs text-slate-500">{explain}</p>
              </div>
            </div>
          </div>
          {permanent && (
            <div className="mt-4 space-y-2">
              <label className="block text-xs font-semibold text-slate-600">Type DELETE to confirm permanent deletion</label>
              <input
                type="text"
                value={typed}
                onChange={(e) => setTyped(e.target.value.toUpperCase())}
                autoComplete="off"
                spellCheck="false"
                className={`
                  cms2-delete-confirm-input w-full text-center uppercase font-mono text-xs
                  ${typedError ? "border-[#dc2626] text-[#dc2626]" : ""}
                `}
                placeholder="DELETE"
              />
              {typedError && typed && (
                <p className="text-xs text-[#dc2626] font-medium mt-1">Please type DELETE exactly.</p>
              )}
            </div>
          )}
        </div>
        <div className="cms2-modal-footer px-6 py-3 bg-slate-50 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="cms2-btn cms2-btn-outline text-sm font-semibold px-4 py-2"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={loading || (permanent && typed !== "DELETE")}
            className={`cms2-btn cms2-btn-danger text-sm font-semibold px-4 py-2 ${loading ? "opacity-70 cursor-not-allowed" : ""}`}
          >
            {loading ? <Loader2 size={14} className="mr-2 animate-spin" /> : permanent ? "Delete Permanently" : "Move to Trash"}
          </button>
        </div>
      </div>
    </div>
  );
};

/* ---------------- Progress Dialog ---------------- */

export interface CmsProgressDialogProps {
  open: boolean;
  onClose?: () => void;
  title: string;
  subtitle?: string;
  steps?: Array<{ label: string; status: "pending" | "active" | "done" | "error" }>;
  progress?: number; // 0-100
  onCancel?: () => void;
  cancelLabel?: string;
}

export const CmsProgressDialog: React.FC<CmsProgressDialogProps> = ({
  open,
  onClose,
  title,
  subtitle,
  steps,
  progress,
  onCancel,
  cancelLabel = "Cancel",
}) => {
  if (!open) return null;
  return (
    <div className="cms2-modal-overlay" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="cms2-modal max-w-md p-0 flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="cms2-modal-header bg-white border-b border-slate-200 px-6 py-4">
          <h3 className="cms2-modal-title font-bold text-slate-900">{title}</h3>
          {onCancel && (
            <button type="button" onClick={onCancel} className="cms2-modal-close text-xs font-semibold text-slate-500 hover:text-slate-700 px-2 py-1 rounded hover:bg-slate-100" aria-label="Cancel">
              {cancelLabel}
            </button>
          )}
        </div>
        <div className="cms2-modal-body px-6 py-4">
          {subtitle && <p className="text-sm text-slate-500 mb-4">{subtitle}</p>}
          {steps && steps.length > 0 ? (
            <div className="space-y-3">
              {steps.map((step, i) => {
                const done = step.status === "done";
                const active = step.status === "active";
                const error = step.status === "error";
                return (
                  <div key={i} className={`flex items-center gap-3 py-2 ${done ? "text-emerald-700" : error ? "text-red-600" : "text-slate-600"}`}>
                    <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-xs font-bold border ${
                      done
                        ? "border-emerald-500 bg-emerald-500 text-white"
                        : active
                        ? "border-[#0f6b7a] bg-[#0f6b7a] text-white animate-pulse"
                        : error
                        ? "border-[#dc2626] bg-[#dc2626] text-white"
                        : "border-slate-200 bg-slate-100 text-slate-400"
                    }`}>
                      {done ? <CheckCircle2 size={10} /> : active ? <Loader2 size={10} className="animate-spin" /> : i + 1}
                    </div>
                    <span className={`text-sm font-medium ${done ? "font-semibold" : ""}`}>{step.label}</span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-slate-600">{subtitle || "Please wait while we process your request."}</p>
              {typeof progress === "number" && (
                <>
                  <div className="w-full bg-slate-200 rounded-full h-2">
                    <div className={`bg-[#0f6b7a] h-2 rounded-full transition-all duration-300`} style={{ width: `${Math.max(0, Math.min(100, progress))}%` }}></div>
                  </div>
                  <p className="text-[10px] font-mono text-slate-500 text-right">{progress}%</p>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/* ---------------- Generic Status Dialog (Success/Error/Warning) ---------------- */

export interface CmsStatusDialogProps {
  open: boolean;
  onClose: () => void;
  variant: Variant;
  title: string;
  message?: string;
  detail?: string;
  confirmLabel?: string;
  onConfirm?: () => void;
  showConfirm?: boolean;
  actions?: React.ReactNode;
}

export const CmsStatusDialog: React.FC<CmsStatusDialogProps> = ({
  open,
  onClose,
  variant,
  title,
  message,
  detail,
  confirmLabel = "OK",
  onConfirm,
  showConfirm = true,
  actions,
}) => {
  if (!open) return null;
  const { border, iconBg, iconColor, text } = variantStyle[variant];
  const Icon = VariantIcon[variant];

  return (
    <div className="cms2-modal-overlay" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="cms2-modal max-w-md p-0 flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="cms2-modal-header bg-white border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2">
            <div className={`w-10 h-10 rounded-full ${iconBg} flex items-center justify-center`}>
              <Icon size={20} className={iconColor} />
            </div>
            <h3 className="cms2-modal-title font-bold text-slate-900">{title}</h3>
          </div>
          <button type="button" onClick={onClose} className="cms2-modal-close" aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="cms2-modal-body px-6 py-5">
          {message && <p className="text-sm font-medium text-slate-900 mb-1">{message}</p>}
          {detail && <p className="text-sm text-slate-500 leading-relaxed">{detail}</p>}
        </div>
        <div className="cms2-modal-footer px-6 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
          {actions}
          {showConfirm && (
            <button
              type="button"
              onClick={onConfirm ? () => { onConfirm(); onClose(); } : onClose}
              className={`cms2-btn cms2-btn-primary text-sm font-semibold px-4 py-2 ${variant === "error" ? "cms2-btn-danger" : ""}`}
            >
              {confirmLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export const CmsSuccessDialog: React.FC<Omit<CmsStatusDialogProps, "variant">> = (props) => <CmsStatusDialog variant="success" {...props} />;
export const CmsErrorDialog: React.FC<Omit<CmsStatusDialogProps, "variant">> = (props) => <CmsStatusDialog variant="error" {...props} />;
export const CmsWarningDialog: React.FC<Omit<CmsStatusDialogProps, "variant">> = (props) => <CmsStatusDialog variant="warning" {...props} />;

/* ---------------- Empty State ---------------- */

export interface CmsEmptyStateProps {
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: React.ReactNode;
  className?: string;
}

export const CmsEmptyState: React.FC<CmsEmptyStateProps> = ({
  title,
  description,
  actionLabel,
  onAction,
  icon,
  className,
}) => (
  <div className={`cms2-empty flex flex-col items-center justify-center py-12 text-center ${className || ""}`}>
    <div className="cms2-empty-icon mb-4">
      {icon || <FileText size={32} className="text-slate-400" />}
    </div>
    <h3 className="cms2-empty-title">{title}</h3>
    {description && <p className="cms2-empty-desc">{description}</p>}
    {actionLabel && onAction && (
      <button type="button" onClick={onAction} className="cms2-btn cms2-btn-primary mt-4 text-sm font-semibold px-4 py-2">
        {actionLabel}
      </button>
    )}
  </div>
);

/* ---------------- Loading State ---------------- */

export interface CmsLoadingStateProps {
  message?: string;
  className?: string;
}

export const CmsLoadingState: React.FC<CmsLoadingStateProps> = ({ message = "Loading…", className }) => (
  <div className={`cms2-loading ${className || ""}`} aria-label={message}>
    <div className="cms2-loading-spinner" />
    <p className="text-sm font-medium text-slate-500">{message}</p>
  </div>
);

/* ---------------- Prompt Dialog ---------------- */

export interface CmsPromptDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (value: string) => void | Promise<void>;
  title: string;
  description: string;
  placeholder?: string;
  label?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: Variant;
  inputType?: "text" | "email" | "password";
  minLength?: number;
  errorMessage?: string;
  busy?: boolean;
  confirmBusyLabel?: string;
}

export const CmsPromptDialog: React.FC<CmsPromptDialogProps> = ({
  open,
  onClose,
  onConfirm,
  title,
  description,
  placeholder,
  label,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "info",
  inputType = "text",
  minLength,
  errorMessage,
  busy = false,
  confirmBusyLabel,
}) => {
  const [value, setValue] = useState("");
  if (!open) return null;
  const { border, iconBg, iconColor, text } = variantStyle[variant];
  const Icon = VariantIcon[variant];
  const isValid = minLength ? value.length >= minLength : value.length > 0;

  return (
    <div className="cms2-modal-overlay" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="cms2-modal max-w-md p-0 flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="cms2-modal-header bg-white border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2">
            <div className={`w-8 h-8 rounded-full ${iconBg} flex items-center justify-center`}>
              <Icon size={16} className={iconColor} />
            </div>
            <h3 className="cms2-modal-title font-bold text-slate-900">{title}</h3>
          </div>
          <button type="button" onClick={onClose} className="cms2-modal-close" aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="cms2-modal-body px-6 py-4">
          <p className="text-sm text-slate-600 leading-relaxed">{description}</p>
          <label className="block text-sm font-semibold text-slate-700 mt-4">
            {label ?? "Enter value"}
            <input
              type={inputType}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={placeholder}
              autoFocus
              disabled={busy}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#2563eb] focus:outline-none disabled:opacity-50"
              onKeyDown={(e) => { if (e.key === "Enter" && isValid) void onConfirm(value); }}
            />
          </label>
          {minLength && errorMessage && !isValid && <p className="text-sm font-medium text-[#dc2626] mt-1">{errorMessage}</p>}
        </div>
        <div className="cms2-modal-footer px-6 py-3 bg-slate-50 border-t border-slate-200 flex gap-2 justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="cms2-btn cms2-btn-outline text-sm font-semibold px-4 py-2 disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={() => { void onConfirm(value); }}
            disabled={busy || !isValid}
            className={`cms2-btn cms2-btn-primary text-sm font-semibold px-4 py-2 ${busy ? "opacity-70 cursor-not-allowed" : ""} disabled:opacity-50`}
          >
            {busy ? (confirmBusyLabel ?? "Processing…") : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

export interface CmsUnsavedChangesDialogProps {
  open: boolean;
  onClose: () => void;
  onDiscard: () => void;
  onSave?: () => void;
}

export const CmsUnsavedChangesDialog: React.FC<CmsUnsavedChangesDialogProps> = ({
  open,
  onClose,
  onDiscard,
  onSave,
}) => {
  if (!open) return null;
  return (
    <div className="cms2-modal-overlay" role="dialog" aria-modal="true" aria-label="Unsaved changes" onClick={onClose}>
      <div className="cms2-modal max-w-md p-0 flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="cms2-modal-header bg-white border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-[#fef3c7] flex items-center justify-center">
              <AlertTriangle size={16} className="text-[#b45309]" />
            </div>
            <h3 className="cms2-modal-title font-bold text-slate-900">Unsaved Changes</h3>
          </div>
          <button type="button" onClick={onClose} className="cms2-modal-close" aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="cms2-modal-body px-6 py-4">
          <p className="text-sm text-slate-600 leading-relaxed">
            You have unsaved changes to this article. Discard them and close the editor, or save first.
          </p>
        </div>
        <div className="cms2-modal-footer px-6 py-3 bg-slate-50 border-t border-slate-200 flex gap-2 justify-end">
          <button type="button" onClick={onClose} className="cms2-btn cms2-btn-outline text-sm font-semibold px-4 py-2">
            Keep Editing
          </button>
          {onSave && (
            <button type="button" onClick={() => { onSave(); onClose(); }} className="cms2-btn cms2-btn-outline text-sm font-semibold px-4 py-2">
              Save & Close
            </button>
          )}
          <button type="button" onClick={onDiscard} className="cms2-btn cms2-btn-danger text-sm font-semibold px-4 py-2">
            Discard Changes
          </button>
        </div>
      </div>
    </div>
  );
};
