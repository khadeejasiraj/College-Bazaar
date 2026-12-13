import { useEffect, useMemo, useRef, useState } from 'react';
import { ImagePlus, Star, Trash2, Undo2 } from 'lucide-react';
import { assetUrl } from '../../services/api';
import { imageFileError } from '../../utils/validation';

/**
 * Multi-image picker with previews.
 * - existing: images already saved (edit mode) — can be marked for removal
 * - files: newly selected File objects
 */
export default function ImagePicker({ existing = [], removedIds, onToggleRemove, files, onFilesChange, max = 5, maxMb = 5, error, onError }) {
  const inputRef = useRef(null);
  const [drag, setDrag] = useState(false);
  const previews = useMemo(() => files.map((f) => ({ file: f, url: URL.createObjectURL(f) })), [files]);
  useEffect(() => () => previews.forEach((p) => URL.revokeObjectURL(p.url)), [previews]);

  const keptExisting = existing.filter((img) => !removedIds.has(img.id));
  const count = keptExisting.length + files.length;
  const remaining = max - count;

  const addFiles = (list) => {
    const incoming = Array.from(list || []);
    const errors = [];
    const ok = [];
    for (const f of incoming) {
      const e = imageFileError(f, maxMb);
      if (e) errors.push(e);
      else ok.push(f);
    }
    if (ok.length > remaining) errors.push(`You can add ${Math.max(remaining, 0)} more image${remaining === 1 ? '' : 's'} (max ${max}).`);
    const accepted = ok.slice(0, Math.max(remaining, 0));
    if (accepted.length) onFilesChange([...files, ...accepted]);
    onError?.(errors[0] || null);
    if (inputRef.current) inputRef.current.value = '';
  };

  const firstId = keptExisting[0]?.id;
  const Tile = ({ src, primary, onRemove, removed, onUndo, label }) => (
    <div className={`group relative aspect-square overflow-hidden rounded-xl border ${removed ? 'border-dashed border-red-300' : 'border-line'} bg-gray-50`}>
      <img src={src} alt={label} className={`h-full w-full object-cover ${removed ? 'opacity-30 grayscale' : ''}`} />
      {primary && !removed && (
        <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-md bg-brand-600 px-1.5 py-0.5 text-[10px] font-semibold text-white"><Star className="h-3 w-3" /> Cover</span>
      )}
      {removed ? (
        <button type="button" onClick={onUndo} className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-xs font-semibold text-red-600" aria-label={`Undo removing ${label}`}>
          <Undo2 className="h-5 w-5" /> Undo
        </button>
      ) : (
        <button type="button" onClick={onRemove} className="absolute right-1.5 top-1.5 rounded-lg bg-white/95 p-1.5 text-red-600 shadow hover:bg-red-50" aria-label={`Remove ${label}`}>
          <Trash2 className="h-4 w-4" />
        </button>
      )}
    </div>
  );

  return (
    <div>
      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); addFiles(e.dataTransfer.files); }}
        className={`grid grid-cols-3 gap-3 rounded-2xl border-2 border-dashed p-3 sm:grid-cols-4 md:grid-cols-5 ${drag ? 'border-brand-500 bg-brand-50' : error ? 'border-red-300 bg-red-50/40' : 'border-line bg-white'}`}
      >
        {existing.map((img) => (
          <Tile key={img.id} src={assetUrl(img.imageUrl)} label="saved image" primary={img.id === firstId}
            removed={removedIds.has(img.id)} onRemove={() => onToggleRemove(img.id)} onUndo={() => onToggleRemove(img.id)} />
        ))}
        {previews.map((p, idx) => (
          <Tile key={p.url} src={p.url} label={p.file.name} primary={!keptExisting.length && idx === 0}
            onRemove={() => onFilesChange(files.filter((f) => f !== p.file))} />
        ))}
        {remaining > 0 && (
          <button type="button" onClick={() => inputRef.current?.click()}
            className="flex aspect-square flex-col items-center justify-center gap-1.5 rounded-xl border border-line bg-gray-50 text-muted transition hover:border-brand-400 hover:bg-brand-50 hover:text-brand-700">
            <ImagePlus className="h-6 w-6" />
            <span className="px-1 text-center text-xs font-medium">Add photo</span>
          </button>
        )}
      </div>
      <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={(e) => addFiles(e.target.files)} />
      <p className="mt-2 text-xs text-muted">
        {count}/{max} images · JPEG, PNG or WebP · up to {maxMb} MB each · The first image is the cover photo. You can also drag &amp; drop.
      </p>
      {error && <p className="mt-1.5 text-xs font-medium text-red-600" role="alert">{error}</p>}
    </div>
  );
}
