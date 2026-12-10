import { Link } from 'react-router-dom'

export function LogoMark({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <rect width="64" height="64" rx="16" fill="#1C2330" />
      <path d="M32 15v32M20 47h24" stroke="#C9A96E" strokeWidth="3" strokeLinecap="round" />
      <path d="M16 23h32" stroke="#C9A96E" strokeWidth="3" strokeLinecap="round" />
      <path d="M16 23l-5 11a6 6 0 0 0 10 0zM48 23l-5 11a6 6 0 0 0 10 0z" fill="none" stroke="#C9A96E" strokeWidth="2.5" strokeLinejoin="round" />
    </svg>
  )
}

export function Wordmark({ to = '/', light = false }: { to?: string; light?: boolean }) {
  return (
    <Link to={to} className="group flex items-center gap-2.5" aria-label="Relationship Court home">
      <LogoMark />
      <span className={`font-serif text-[1.15rem] font-medium tracking-tight ${light ? 'text-paper' : 'text-ink'}`}>
        Relationship <span className="text-brass">Court</span>
      </span>
    </Link>
  )
}
