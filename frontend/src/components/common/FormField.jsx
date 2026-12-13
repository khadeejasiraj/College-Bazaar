import { forwardRef, useId, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export function Field({ label, htmlFor, error, hint, required, children, className = '', optional }) {
  return (
    <div className={className}>
      {label && (
        <label htmlFor={htmlFor} className="mb-1.5 flex items-center gap-1 text-sm font-medium text-ink">
          {label}
          {required && <span className="text-red-500" aria-hidden>*</span>}
          {optional && <span className="text-xs font-normal text-muted">(optional)</span>}
        </label>
      )}
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} className="mt-1.5 text-xs font-medium text-red-600" role="alert">{error}</p>
      ) : hint ? (
        <p className="mt-1.5 text-xs text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export const Input = forwardRef(function Input({ label, error, hint, required, optional, icon: Icon, className = '', id, right, ...props }, ref) {
  const auto = useId();
  const fid = id || auto;
  return (
    <Field label={label} htmlFor={fid} error={error} hint={hint} required={required} optional={optional} className={className}>
      <div className="relative">
        {Icon && <Icon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />}
        <input
          ref={ref}
          id={fid}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${fid}-error` : undefined}
          className={`field-input ${Icon ? 'pl-10' : ''} ${right ? 'pr-11' : ''} ${error ? 'field-input-error' : ''}`}
          {...props}
        />
        {right && <div className="absolute inset-y-0 right-1.5 flex items-center">{right}</div>}
      </div>
    </Field>
  );
});

export const PasswordInput = forwardRef(function PasswordInput(props, ref) {
  const [show, setShow] = useState(false);
  return (
    <Input
      ref={ref}
      type={show ? 'text' : 'password'}
      {...props}
      right={
        <button type="button" onClick={() => setShow((s) => !s)} className="rounded-lg p-2 text-muted hover:bg-gray-100 hover:text-ink" aria-label={show ? 'Hide password' : 'Show password'}>
          {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      }
    />
  );
});

export const Select = forwardRef(function Select({ label, error, hint, required, optional, className = '', id, children, placeholder, ...props }, ref) {
  const auto = useId();
  const fid = id || auto;
  return (
    <Field label={label} htmlFor={fid} error={error} hint={hint} required={required} optional={optional} className={className}>
      <select ref={ref} id={fid} aria-invalid={Boolean(error)} className={`field-input appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 20 20%22 fill=%22%2373718A%22><path d=%22M5.23 7.21a.75.75 0 011.06.02L10 11.17l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z%22/></svg>')] bg-[length:1.25rem] bg-[right_0.75rem_center] bg-no-repeat pr-10 ${error ? 'field-input-error' : ''}`} {...props}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {children}
      </select>
    </Field>
  );
});

export const Textarea = forwardRef(function Textarea({ label, error, hint, required, optional, className = '', id, maxLength, value, ...props }, ref) {
  const auto = useId();
  const fid = id || auto;
  return (
    <Field label={label} htmlFor={fid} error={error} required={required} optional={optional} className={className}
      hint={hint || (maxLength ? `${(value || '').length}/${maxLength} characters` : undefined)}>
      <textarea ref={ref} id={fid} maxLength={maxLength} value={value} aria-invalid={Boolean(error)} className={`field-input min-h-[7rem] resize-y ${error ? 'field-input-error' : ''}`} {...props} />
    </Field>
  );
});

export function Checkbox({ label, className = '', ...props }) {
  return (
    <label className={`inline-flex cursor-pointer items-center gap-2 text-sm text-ink ${className}`}>
      <input type="checkbox" className="h-4 w-4 rounded border-gray-300 accent-brand-600" {...props} />
      {label}
    </label>
  );
}
