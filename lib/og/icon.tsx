import { ImageResponse } from 'next/og';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

// The app icon: a newspaper-clipping square in deep blue with the
// orange "AI" from the wordmark.
export async function iconResponse(size: number, maskable = false): Promise<ImageResponse> {
  const font = await readFile(path.join(process.cwd(), 'lib/og/fonts/newsreader-latin-500-normal.woff'));
  const inset = maskable ? size * 0.12 : 0;
  return new ImageResponse(
    (
      <div style={{ width: size, height: size, display: 'flex', background: '#04365f', padding: inset }}>
        <div
          style={{
            flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontFamily: 'Newsreader', fontSize: (size - inset * 2) * 0.52, color: '#e5652f',
            letterSpacing: -size * 0.01, borderBottom: `${Math.max(2, size * 0.035)}px solid #e3b23c`,
          }}
        >
          AI
        </div>
      </div>
    ),
    { width: size, height: size, fonts: [{ name: 'Newsreader', data: font, weight: 500, style: 'normal' }] },
  );
}
