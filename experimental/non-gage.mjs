// Prototype HTTP : compatible Workers, NON validé de bout en bout sur Cloudflare.
const ORIGIN = 'https://siv.interieur.gouv.fr';
const BASE = ORIGIN + '/map-usg-ui/';
export class Stop extends Error {
  constructor(code, status = 502) { super(code); this.code = code; this.status = status; }
}
export function safeURL(value, base = BASE) {
  const u = new URL(value, base);
  if (u.origin !== ORIGIN || !u.pathname.startsWith('/map-usg-ui/') || u.username || u.password)
    throw new Stop('DESTINATION_REFUSEE');
  return u.href;
}
export class CookieJar {
  constructor() { this.items = new Map(); }
  absorb(lines, url) {
    const u = new URL(url);
    for (const line of lines) {
      const [pair, ...attrs] = line.split(';'); const eq = pair.indexOf('=');
      if (eq < 1) continue;
      const name = pair.slice(0, eq).trim(), value = pair.slice(eq + 1).trim();
      const a = Object.fromEntries(attrs.map(s => { const i = s.indexOf('=');
        return i < 0 ? [s.trim().toLowerCase(), true] : [s.slice(0,i).trim().toLowerCase(), s.slice(i+1).trim()]; }));
      // Ce client n'accepte que les cookies applicables au seul hôte SIV autorisé.
      if (a.domain && !(u.hostname === String(a.domain).replace(/^\./, '') ||
        u.hostname.endsWith('.' + String(a.domain).replace(/^\./, '')))) continue;
      const path = typeof a.path === 'string' && a.path.startsWith('/') ? a.path : u.pathname.slice(0, u.pathname.lastIndexOf('/') + 1);
      let expires = a.expires ? Date.parse(a.expires) : Infinity;
      if (!Number.isFinite(expires)) expires = Infinity;
      if (a['max-age'] !== undefined && /^-?\d+$/.test(a['max-age'])) expires = Date.now() + Number(a['max-age']) * 1000;
      const key = name + '\n' + path;
      if (expires <= Date.now()) this.items.delete(key);
      else this.items.set(key, { name, value, path, expires });
    }
  }
  header(url) {
    const u = new URL(safeURL(url));
    return [...this.items.values()].filter(c => c.expires > Date.now() &&
      (u.pathname === c.path || (u.pathname.startsWith(c.path) && (c.path.endsWith('/') || u.pathname[c.path.length] === '/'))))
      .sort((a,b) => b.path.length - a.path.length).map(c => c.name + '=' + c.value).join('; ');
  }
}
export class Session {
  constructor(fetcher = fetch) { this.fetcher = fetcher; this.jar = new CookieJar(); this.calls = 0; }
  async request(url, method = 'GET', body, referer) {
    url = safeURL(url);
    for (let hop = 0; hop < 6; hop++) {
      if (++this.calls > 16) throw new Stop('TROP_ETAPES');
      const headers = new Headers({Accept:'text/html,application/pdf;q=0.9,*/*;q=0.5'});
      const cookie = this.jar.header(url); if (cookie) headers.set('Cookie', cookie);
      if (referer) headers.set('Referer', safeURL(referer));
      if (method === 'POST') { headers.set('Content-Type','application/x-www-form-urlencoded'); headers.set('Origin', ORIGIN); }
      const response = await this.fetcher(url, {method, body, headers, redirect:'manual', signal:AbortSignal.timeout(20000), cache:'no-store'});
      // Ne jamais couper Set-Cookie sur une virgule : Expires contient une virgule.
      const lines = typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie() : response.headers.getAll('Set-Cookie');
      this.jar.absorb(lines, url);
      if ([301,302,303,307,308].includes(response.status)) {
        const location = response.headers.get('Location'); await response.body?.cancel();
        if (!location) throw new Stop('REDIRECTION_INVALIDE');
        referer = url; url = safeURL(location, url);
        if (response.status === 303 || ([301,302].includes(response.status) && method === 'POST')) { method = 'GET'; body = undefined; }
        continue;
      }
      if (!response.ok) { await response.body?.cancel(); throw new Stop('SIV_HTTP_' + response.status); }
      return {response, url};
    }
    throw new Stop('TROP_REDIRECTIONS');
  }
}
async function bytesBounded(response, max) {
  const reader = response.body?.getReader(); if (!reader) throw new Stop('REPONSE_VIDE');
  const chunks = []; let size = 0;
  for (;;) { const {value, done} = await reader.read(); if (done) break;
    size += value.byteLength; if (size > max) { await reader.cancel(); throw new Stop('REPONSE_TROP_GRANDE'); } chunks.push(value); }
  const data = new Uint8Array(size); let off = 0;
  for (const chunk of chunks) { data.set(chunk, off); off += chunk.length; } return data;
}
async function parsePage(result) {
  const raw = await bytesBounded(result.response, 512 * 1024);
  const charset = /charset=([^;\s]+)/i.exec(result.response.headers.get('Content-Type') || '')?.[1] || 'utf-8';
  const html = new TextDecoder(charset).decode(raw);
  if (/captcha|g-recaptcha|hcaptcha|cf-turnstile|verify you are human|access denied|automated access|accès refusé/i.test(html))
    throw new Stop('VERIFICATION_OU_REFUS_SITE', 409);
  const forms = [], links = []; let current = null;
  const rewriter = new HTMLRewriter()
    .on('form', {element(e) {
      current = {action:safeURL(e.getAttribute('action') || result.url, result.url), method:(e.getAttribute('method') || 'GET').toUpperCase(), fields:[]};
      forms.push(current); e.onEndTag(() => { current = null; });
    }})
    .on('form input', {element(e) { if (!current || e.hasAttribute('disabled')) return;
      const name = e.getAttribute('name'); if (name) current.fields.push({name, value:e.getAttribute('value') || '', type:(e.getAttribute('type') || 'text').toLowerCase()});
    }})
    .on('a', {element(e) { links.push({href:e.getAttribute('href') || '', onclick:e.getAttribute('onclick') || ''}); }});
  await rewriter.transform(new Response(html)).text();
  return {forms, links, html, url:result.url};
}
function formBody(form, overrides, submitName) {
  if (form.method !== 'POST') throw new Stop('METHODE_FORMULAIRE_MODIFIEE');
  const body = new URLSearchParams();
  for (const f of form.fields) {
    if (['button','reset','file','image'].includes(f.type) || (f.type === 'submit' && f.name !== submitName) || ['radio','checkbox'].includes(f.type)) continue;
    body.append(f.name, f.value);
  }
  for (const [k,v] of Object.entries(overrides)) body.set(k,v);
  return body.toString();
}
export function validate(data) {
  if (!data || typeof data !== 'object') throw new Stop('DONNEES_INVALIDES',400);
  const {plate, firstRegistration, certificateDate, personName = '', companyName = ''} = data;
  if (typeof plate !== 'string' || plate.length > 12 || !/^[A-Z0-9 -]{3,12}$/.test(plate)) throw new Stop('IMMATRICULATION_INVALIDE',400);
  for (const s of [firstRegistration,certificateDate]) {
    if (typeof s !== 'string' || !/^\d{2}\/\d{2}\/\d{4}$/.test(s)) throw new Stop('DATE_INVALIDE',400);
    const [d,m,y] = s.split('/').map(Number), date = new Date(Date.UTC(y,m-1,d));
    if (y < 1900 || date.getUTCDate() !== d || date.getUTCMonth() !== m-1 || date.getUTCFullYear() !== y) throw new Stop('DATE_INVALIDE',400);
  }
  if (typeof personName !== 'string' || typeof companyName !== 'string' || personName.length > 161 || companyName.length > 80 ||
      Boolean(personName.trim()) === Boolean(companyName.trim())) throw new Stop('TITULAIRE_INVALIDE',400);
  return {plate, firstRegistration, certificateDate, personName, companyName};
}
export async function obtain(data) {
  const d = validate(data), s = new Session(); // Session isolée par dossier, jamais globale.
  let page = await parsePage(await s.request(BASE + 'do/accueil_certificat'));
  const start = page.forms.find(f => f.fields.some(x => x.name === 'Commencer'));
  if (!start || new URL(start.action).pathname !== '/map-usg-ui/do/csa_retour_dem_certificat') throw new Stop('FORMULAIRE_ACCUEIL_MODIFIE');
  page = await parsePage(await s.request(start.action,'POST',formBody(start,{},'Commencer'),page.url));
  const form = page.forms.find(f => new URL(f.action).pathname === '/map-usg-ui/do/csa_valid_dem_certificat');
  const fields = ['numeroImmatriculation','datePremImmat','dateCi','nomEtPrenom','raisonSociale'];
  if (!form || !fields.every(n => form.fields.some(f => f.name === 'rechercheDossier.' + n))) throw new Stop('FORMULAIRE_DEMANDE_MODIFIE');
  const body = formBody(form, {
    'rechercheDossier.numeroImmatriculation':d.plate, 'rechercheDossier.datePremImmat':d.firstRegistration,
    'rechercheDossier.dateCi':d.certificateDate, 'rechercheDossier.nomEtPrenom':d.personName,
    'rechercheDossier.raisonSociale':d.companyName, hact:'poursuivre'
  }, 'Valideretterminer');
  page = await parsePage(await s.request(form.action,'POST',body,page.url));
  if (!page.links.some(l => l.onclick.includes('DOC_SITUATION_ADMINISTRATIVE'))) throw new Stop('DEMANDE_NON_VALIDEE',422);
  // URL réellement observée dans le navigateur. Ne pas deviner de POST caché.
  let result = await s.request(BASE + 'pages/common/getPdf.jsp?typeDoc=DOC_SITUATION_ADMINISTRATIVE','GET',undefined,page.url);
  if (!(result.response.headers.get('Content-Type') || '').toLowerCase().includes('application/pdf')) {
    page = await parsePage(result);
    // L'intermédiaire JSP n'a pas été capturé dans cette étude. On n'exécute pas son JS.
    // Avance uniquement si un vrai formulaire POST vers l'action observée est présent.
    const pdfForm = page.forms.find(f => new URL(f.action).pathname === '/map-usg-ui/do/ouvrirPdfAction');
    if (!pdfForm) throw new Stop('ETAPE_PDF_JS_A_ANALYSER',409);
    result = await s.request(pdfForm.action,'POST',formBody(pdfForm,{}),page.url);
  }
  if (!(result.response.headers.get('Content-Type') || '').toLowerCase().includes('application/pdf')) {
    await result.response.body?.cancel(); throw new Stop('PDF_NON_RECU');
  }
  const pdf = await bytesBounded(result.response, 5 * 1024 * 1024);
  if (new TextDecoder().decode(pdf.subarray(0,5)) !== '%PDF-') throw new Stop('SIGNATURE_PDF_INVALIDE');
  return new Response(pdf, {headers:{'Content-Type':'application/pdf','Cache-Control':'private, no-store',
    'Content-Disposition':`attachment; filename="Non_gage_${d.plate.replace(/[^A-Z0-9-]/g,'_')}.pdf"`, 'X-Content-Type-Options':'nosniff'}});
}
export default {
  async fetch(request, env) {
    const json = (body,status) => Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
    // Appel serveur SELLENS uniquement : ne pas embarquer ce secret dans le front.
    if (!env.SELLENS_API_TOKEN || request.headers.get('Authorization') !== 'Bearer ' + env.SELLENS_API_TOKEN) return json({error:'NON_AUTORISE'},401);
    if (new URL(request.url).pathname !== '/api/non-gage' || request.method !== 'POST') return json({error:'ROUTE_INVALIDE'},404);
    if (!(request.headers.get('Content-Type') || '').startsWith('application/json')) return json({error:'JSON_REQUIS'},415);
    try {
      const bytes = await bytesBounded(request,4096); const data = JSON.parse(new TextDecoder().decode(bytes));
      return await obtain(data);
    } catch (e) {
      if (e instanceof SyntaxError) return json({error:'JSON_INVALIDE'},400);
      return json({error:e instanceof Stop ? e.code : 'ERREUR_TECHNIQUE', manualURL:BASE+'do/accueil_certificat'}, e instanceof Stop ? e.status : 502);
    }
  }
};
