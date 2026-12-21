import { useState } from 'react';
import { Waveform } from '@phosphor-icons/react';

interface ArtworkTileProps {
  src?: string;
  alt: string;
  gradient?: string;
  className?: string;
  titleHint?: string;
}

export function ArtworkTile({
  src,
  alt,
  gradient = 'from-violet-950 via-indigo-950 to-slate-950',
  className = 'w-full aspect-square',
  titleHint,
}: ArtworkTileProps) {
  const [failed, setFailed] = useState(false);

  if (src && !failed) {
    return (
      <div className={`relative overflow-hidden bg-slate-900 ${className}`}>
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br ${gradient} flex flex-col items-center justify-center p-4 text-center ${className}`}
      aria-label={alt}
    >
      <div
        className="absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'radial-gradient(circle at 25% 25%, rgba(96, 165, 250, 0.45), transparent 55%), radial-gradient(circle at 75% 80%, rgba(139, 92, 246, 0.45), transparent 55%)',
        }}
      />
      <Waveform size={28} weight="duotone" className="relative text-cyan-200/85 mb-1.5" />
      {titleHint && (
        <span className="relative text-[11px] font-medium tracking-wide text-white/75 line-clamp-2 max-w-[90%]">
          {titleHint}
        </span>
      )}
    </div>
  );
}
