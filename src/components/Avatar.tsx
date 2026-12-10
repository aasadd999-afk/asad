import { useEffect, useState } from 'react'
import { signedUrl } from '../lib/api'
import { cx } from './ui'

export function Avatar({ name, path, size = 36, className }: { name?: string | null; path?: string | null; size?: number; className?: string }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    setUrl(null)
    if (path) signedUrl('avatars', path, 3600).then((u) => live && setUrl(u))
    return () => { live = false }
  }, [path])
  const initials = (name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('')
  return (
    <span
      className={cx('inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-brass-soft font-serif text-brass-deep ring-2 ring-surface', className)}
      style={{ width: size, height: size, fontSize: size * 0.4 }}
      aria-label={name ?? undefined}
    >
      {url ? <img src={url} alt="" className="h-full w-full object-cover" /> : initials}
    </span>
  )
}
