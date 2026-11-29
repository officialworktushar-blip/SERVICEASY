'use client';

import Link from 'next/link';

export default function GlobalError({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const reference = error.digest ? ` Reference: ${error.digest}.` : '';

  return (
    <html lang="en">
      <body
        style={{
          display: 'flex',
          minHeight: '100vh',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#F4F6FA',
          color: '#14264A',
          fontFamily: 'system-ui, sans-serif',
          padding: '24px'
        }}
      >
        <main style={{ maxWidth: '420px', textAlign: 'center' }}>
          <h1 style={{ fontSize: '24px', margin: '0 0 12px' }}>Service temporarily unavailable</h1>
          <p style={{ fontSize: '14px', lineHeight: 1.6, color: '#42557A', margin: '0 0 24px' }}>
            We couldn&apos;t load the application. Please try again.{reference}
          </p>
          <button
            type="button"
            onClick={reset}
            style={{
              background: '#D7263D',
              border: 0,
              borderRadius: '8px',
              color: '#fff',
              cursor: 'pointer',
              font: 'inherit',
              fontWeight: 700,
              padding: '12px 20px'
            }}
          >
            Try again
          </button>
          <div style={{ marginTop: '16px' }}>
            <Link href="/" style={{ color: '#14264A', fontWeight: 600 }}>
              Go to home
            </Link>
          </div>
        </main>
      </body>
    </html>
  );
}
