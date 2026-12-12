// server/audd.js
// Proxies audio fingerprinting requests to the AudD API.
// The API key is kept server-side and never sent to the client.
// If no key is configured, requests are sent without one — AudD allows
// a limited number of free recognitions per day in keyless mode.

const https = require('https');
const http = require('http');

const AUDD_ENDPOINT = 'https://api.audd.io/';

// Parse AudD's "timecode" ("MM:SS" or "HH:MM:SS") into seconds. Returns null if
// absent or malformed.
function parseTimecode(tc) {
  if (typeof tc !== 'string') return null;
  const parts = tc.split(':').map(Number);
  if (parts.some((n) => !Number.isFinite(n))) return null;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return null;
}

/**
 * Identify a song from a raw audio Buffer (e.g. WebM/Opus from MediaRecorder).
 *
 * Returns a common recognizer-result shape on success, or null on no match / error:
 *   { title, artist, timecode?, length?, ids? }
 *     - timecode: seconds into the track where the clip matched (from AudD "timecode" "MM:SS")
 *     - length:   track length in seconds (from apple_music.durationInMillis), if available
 *     - ids:      external IDs (currently { appleMusic? }) for future exact matching
 * timecode + length drive the client's "sleep until near the song's end" loop
 * (see GameScreen.jsx). Any recognizer added later (e.g. ACRCloud) should return
 * this same shape so the client timing logic needs no changes.
 *
 * @param {Buffer} audioBuffer
 * @returns {Promise<{title:string,artist:string,timecode?:number,length?:number,ids?:object}|null>}
 */
async function identify(audioBuffer) {
  const apiKey = process.env.AUDD_API_KEY || '';

  // Build a multipart/form-data body manually — no external deps needed.
  const boundary = '----AuddBoundary' + Date.now().toString(16);
  const parts = [];

  // api_token field (may be empty string when no key configured)
  if (apiKey) {
    parts.push(
      `--${boundary}\r\n` +
      `Content-Disposition: form-data; name="api_token"\r\n\r\n` +
      `${apiKey}\r\n`
    );
  }

  // return field — request Apple Music enrichment so the response carries track
  // length (apple_music.durationInMillis). Apple Music is AudD's own metadata
  // enrichment (not a direct Apple API call we make) and, unlike the spotify
  // block, keeps Spotify-sourced metadata off the public path. The base result
  // still includes title/artist/timecode regardless of this value.
  parts.push(
    `--${boundary}\r\n` +
    `Content-Disposition: form-data; name="return"\r\n\r\n` +
    `apple_music\r\n`
  );

  // audio file field
  const fileHeader =
    `--${boundary}\r\n` +
    `Content-Disposition: form-data; name="file"; filename="clip.webm"\r\n` +
    `Content-Type: audio/webm\r\n\r\n`;

  const closing = `\r\n--${boundary}--\r\n`;

  const headerBuf = Buffer.from(parts.join('') + fileHeader, 'utf8');
  const closingBuf = Buffer.from(closing, 'utf8');
  const body = Buffer.concat([headerBuf, audioBuffer, closingBuf]);

  return new Promise((resolve) => {
    const url = new URL(AUDD_ENDPOINT);
    const reqOptions = {
      hostname: url.hostname,
      path: url.pathname,
      method: 'POST',
      headers: {
        'Content-Type': `multipart/form-data; boundary=${boundary}`,
        'Content-Length': body.length,
      },
    };

    const req = https.request(reqOptions, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        try {
          const json = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          if (json.status === 'success' && json.result) {
            const r = json.result;
            const out = { title: r.title, artist: r.artist };

            // timecode "MM:SS" (or "HH:MM:SS") → seconds into the track
            const tc = parseTimecode(r.timecode);
            if (tc != null) out.timecode = tc;

            // track length (seconds) from Apple Music enrichment, if present
            const ms = r.apple_music && Number(r.apple_music.durationInMillis);
            if (ms && ms > 0) out.length = Math.round(ms / 1000);

            // external IDs for future exact matching (kept out of the match path for now)
            if (r.apple_music && r.apple_music.id) out.ids = { appleMusic: r.apple_music.id };

            resolve(out);
          } else {
            resolve(null);
          }
        } catch (e) {
          console.error('AudD parse error:', e.message);
          resolve(null);
        }
      });
    });

    req.on('error', (err) => {
      console.error('AudD request error:', err.message);
      resolve(null);
    });

    req.write(body);
    req.end();
  });
}

module.exports = { identify };
