import { ImageResponse } from 'next/og';

export const alt = 'BlogPilot — AI SEO platform for organic traffic, free SEO tools, and GEO';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px 72px',
          background:
            'linear-gradient(135deg, #111614 0%, #111614 48%, #2F6B4C 100%)',
          color: '#F0F1ED',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <div
            style={{
              width: 64,
              height: 64,
              borderRadius: 18,
              background: 'linear-gradient(145deg, #1D4B37, #123527)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              fontSize: 30,
              fontWeight: 700,
            }}
          >
            BP
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontSize: 30, fontWeight: 700, letterSpacing: -0.5 }}>
              BlogPilot AI
            </div>
            <div style={{ fontSize: 18, color: '#E5C99A', marginTop: 2 }}>
              AI SEO Growth Agent
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 980 }}>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              fontSize: 58,
              fontWeight: 700,
              lineHeight: 1.08,
              letterSpacing: -1.5,
            }}
          >
            <span>Organic traffic. Affiliate revenue</span>
            <span style={{ color: '#E5C99A', fontStyle: 'italic' }}>
              Free SEO tools to start
            </span>
          </div>
          <div style={{ display: 'flex', fontSize: 24, color: '#E2E3DE', lineHeight: 1.45 }}>
            Keyword research · AI writing · GEO &amp; AI citations · WordPress publishing
          </div>
        </div>

        <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
          {['49 free tools', 'GEO ready', 'Start free — no card'].map((chip) => (
            <div
              key={chip}
              style={{
                display: 'flex',
                padding: '10px 20px',
                borderRadius: 999,
                border: '1px solid rgba(237, 204, 136, 0.45)',
                background: 'rgba(237, 204, 136, 0.12)',
                color: '#E5C99A',
                fontSize: 18,
                fontWeight: 600,
              }}
            >
              {chip}
            </div>
          ))}
        </div>
      </div>
    ),
    { ...size },
  );
}
