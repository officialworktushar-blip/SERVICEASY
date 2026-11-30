'use client';

import { useEffect } from 'react';

export default function GlobalError({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    if (process.env.NODE_ENV === 'development') console.error(error);
  }, [error]);

  const supportPhone = process.env.NEXT_PUBLIC_SUPPORT_PHONE || '+910000000000';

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
        <main style={{ maxWidth: '460px', textAlign: 'center' }}>
          <p
            style={{
              color: '#D7263D',
              fontSize: '12px',
              fontWeight: 800,
              letterSpacing: '0.16em',
              margin: '0 0 12px',
              textTransform: 'uppercase'
            }}
          >
            500
          </p>
          <h1 style={{ fontSize: '28px', lineHeight: 1.2, margin: '0 0 12px' }}>We need a moment</h1>
          <p style={{ fontSize: '14px', lineHeight: 1.6, color: '#42557A', margin: '0' }}>
            Something went wrong on our side. Your booking is safe; please try again or call support for urgent help.
          </p>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '12px',
              justifyContent: 'center',
              marginTop: '24px'
            }}
          >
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
            <a
              href="/"
              style={{
                borderRadius: '8px',
                border: '1px solid #14264A',
                color: '#14264A',
                font: 'inherit',
                fontWeight: 700,
                padding: '11px 19px',
                textDecoration: 'none'
              }}
            >
              Go to Home
            </a>
            <a
              href={`tel:${supportPhone.replace(/[^\d+]/g, '')}`}
              style={{
                borderRadius: '8px',
                border: '1px solid #D7263D',
                color: '#D7263D',
                font: 'inherit',
                fontWeight: 700,
                padding: '11px 19px',
                textDecoration: 'none'
              }}
            >
              Call {supportPhone}
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
