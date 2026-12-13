import { useState } from 'react';
import { ChevronLeft, ChevronRight, ImageOff } from 'lucide-react';
import { assetUrl } from '../../services/api';

export default function ImageGallery({ images = [], title }) {
  const [i, setI] = useState(0);
  if (!images.length) {
    return <div className="card flex aspect-[4/3] items-center justify-center text-muted"><ImageOff className="h-10 w-10" /></div>;
  }
  const go = (d) => setI((x) => (x + d + images.length) % images.length);
  return (
    <div>
      <div className="card relative aspect-[4/3] overflow-hidden bg-gray-50">
        <img src={assetUrl(images[i].imageUrl)} alt={`${title} — image ${i + 1} of ${images.length}`} className="h-full w-full object-contain" />
        {images.length > 1 && (
          <>
            <button onClick={() => go(-1)} className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-2 text-ink shadow hover:bg-white" aria-label="Previous image"><ChevronLeft className="h-5 w-5" /></button>
            <button onClick={() => go(1)} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-2 text-ink shadow hover:bg-white" aria-label="Next image"><ChevronRight className="h-5 w-5" /></button>
            <span className="absolute bottom-3 right-3 rounded-full bg-ink/70 px-2.5 py-1 text-xs font-medium text-white">{i + 1} / {images.length}</span>
          </>
        )}
      </div>
      {images.length > 1 && (
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {images.map((img, idx) => (
            <button key={img.id} onClick={() => setI(idx)} aria-label={`Show image ${idx + 1}`} aria-current={idx === i}
              className={`h-16 w-16 shrink-0 overflow-hidden rounded-xl ring-2 transition sm:h-20 sm:w-20 ${idx === i ? 'ring-brand-600' : 'ring-transparent opacity-70 hover:opacity-100'}`}>
              <img src={assetUrl(img.imageUrl)} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
