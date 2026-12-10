import { useState } from 'react';
import { CarFront } from 'lucide-react';

interface VehicleImageProps {
  src?: string;
  alt: string;
  className?: string;
  modelName?: string;
}

export function VehicleImage({ src, alt, className = '', modelName }: VehicleImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 via-slate-50 to-slate-200 text-slate-500 ${className}`}
        role="img"
        aria-label={alt}
      >
        <CarFront className="h-8 w-8 text-slate-400" strokeWidth={1.5} />
        {modelName && (
          <span className="mt-1.5 text-xs font-medium text-slate-600 px-2 text-center truncate max-w-full">
            {modelName}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
}
