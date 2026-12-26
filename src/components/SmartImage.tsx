import { useState } from 'react';
import { CalendarDays } from 'lucide-react';

interface SmartImageProps {
  src?: string;
  alt: string;
  title: string;
  accentColor?: string;
  className?: string;
}

export function SmartImage({
  src,
  alt,
  title,
  accentColor = '#1E3A5F',
  className = '',
}: SmartImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`relative flex flex-col justify-between overflow-hidden p-6 text-white ${className}`}
        style={{
          background: `linear-gradient(135deg, ${accentColor} 0%, #101824 100%)`,
        }}
        role="img"
        aria-label={alt}
      >
        <CalendarDays className="h-5 w-5 text-white/60" aria-hidden="true" />
        <p className="font-display text-lg leading-snug text-white/95 line-clamp-3 text-balance">
          {title}
        </p>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
