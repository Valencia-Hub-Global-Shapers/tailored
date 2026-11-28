import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="section">
      <div className="wrap" style={{ maxWidth: 640 }}>
        <div className="eyebrow"><span className="no">404</span><span>TAIlored</span></div>
        <h1 className="page-title">This page does not exist. / Esta página no existe.</h1>
        <Link className="btn" style={{ marginTop: 24 }} href="/">TAIlored</Link>
      </div>
    </main>
  );
}
