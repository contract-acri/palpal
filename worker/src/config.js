// PalPal settings, built into the code. Keep this GitHub repo PRIVATE.
// Anything set as a Cloudflare secret with the same name overrides the value here.
export const CONFIG = {
  APP_URL: 'https://vlog.acriindia.org.in',
  ADMIN_USER: 'fenu',
  VAPID_SUBJECT: 'mailto:palpal@journals.acriindia.org',

  // Apps Script Web app URL
  GAS_URL: 'https://script.google.com/macros/s/AKfycbyH3P8HWpq1QYtzm8QOFKisLUyX0K1H6z0qzfEWncwQuGjdJ-kGhH0MLiQXZZW6GWKSvw/exec',

  GAS_KEY: 'e390cbf4c8ba436faddab21452e013141926812c59ef40d6ba379e3539615615',
  SESSION_SECRET: '570ae07128c2f99892110445225549843834b8349e12fd34162f591d41ce57b9',

  // Default password for both of you. Each of you can change your own in Settings → Password.
  DEFAULT_PASSWORD: '2704',

  // iPhone notification keys
  VAPID_PUBLIC: 'BH31ww5D3L5bYQ8x2JvwpkmDybcHZfOC4LXT0TehA8wbW2_qbUgehv9bjp6T-XMwMjhzIr7g3SUvdAO7fBlSvj4',
  VAPID_PRIVATE_JWK: '{"kty":"EC","crv":"P-256","x":"ffXDDkPcvlthDzHYm_CmSYPJtwdl84LgtdPRN6EDzBs","y":"W2_qbUgehv9bjp6T-XMwMjhzIr7g3SUvdAO7fBlSvj4","d":"5KxqdO6BZlcS8zlRcbc6ZAvkFHC5UimhViZvZ6OGmYU"}'
};
