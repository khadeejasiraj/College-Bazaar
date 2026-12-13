import { Check, X } from 'lucide-react';
import { PASSWORD_RULES } from '../../utils/validation';

export default function PasswordStrength({ password }) {
  const passed = PASSWORD_RULES.filter((r) => r.test(password)).length;
  const pct = (passed / PASSWORD_RULES.length) * 100;
  const color = passed <= 2 ? 'bg-red-500' : passed <= 4 ? 'bg-amber-500' : 'bg-emerald-500';
  const label = !password ? '' : passed <= 2 ? 'Weak' : passed <= 4 ? 'Almost there' : 'Strong';
  return (
    <div className="mt-2 space-y-2">
      <div className="flex items-center gap-3">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-200">
          <div className={`h-full rounded-full transition-all ${color}`} style={{ width: password ? `${pct}%` : 0 }} />
        </div>
        <span className="w-20 text-right text-xs font-medium text-muted">{label}</span>
      </div>
      <ul className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2">
        {PASSWORD_RULES.map((r) => {
          const ok = r.test(password);
          return (
            <li key={r.id} className={`flex items-center gap-1.5 text-xs ${ok ? 'text-emerald-700' : 'text-muted'}`}>
              {ok ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5 opacity-60" />}
              {r.label}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
