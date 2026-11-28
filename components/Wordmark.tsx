import Link from 'next/link';

export function Wordmark({ href, className }: { href?: string; className?: string }) {
  const inner = (
    <>
      T<span className="ai">AI</span>lored
    </>
  );
  if (!href) return <span className={`wordmark ${className ?? ''}`}>{inner}</span>;
  return (
    <Link href={href} className={`wordmark ${className ?? ''}`} aria-label="TAIlored">
      {inner}
    </Link>
  );
}
