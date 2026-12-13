import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';

const TONES = {
  info: ['bg-brand-50 border-brand-200 text-brand-900', Info, 'text-brand-600'],
  success: ['bg-emerald-50 border-emerald-200 text-emerald-900', CheckCircle2, 'text-emerald-600'],
  warning: ['bg-amber-50 border-amber-200 text-amber-900', AlertTriangle, 'text-amber-600'],
  error: ['bg-red-50 border-red-200 text-red-900', XCircle, 'text-red-600'],
};

export default function Alert({ tone = 'info', title, children, className = '', action }) {
  const [cls, Icon, iconCls] = TONES[tone];
  return (
    <div className={`flex gap-3 rounded-xl border p-3.5 text-sm ${cls} ${className}`} role={tone === 'error' ? 'alert' : 'status'}>
      <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${iconCls}`} aria-hidden />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={title ? 'mt-0.5 opacity-90' : ''}>{children}</div>}
      </div>
      {action}
    </div>
  );
}
