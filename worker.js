import {readCG} from './cg-ai.js';
import {obtain, Stop} from './experimental/non-gage.mjs';
import {reprise} from './reprise-worker.js';
import {PDFDocument, StandardFonts, rgb} from 'pdf-lib';
import {zipSync,unzipSync,strToU8,strFromU8} from 'fflate';
const keys='client numero voie cp ville date vehicule commande reprise immat mec vin_reprise date_cg titulaire cv accessoires plaques bac club dossier roole traitement assurance carburant redevance taxe cg lib_roole lib_traitement lib_assurance vin_neuf'.split(' ');
const json=(v,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'no-store'}});
function b64(a){let s='';for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode(...a.subarray(i,i+8192));return btoa(s)}
const xml=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
function replaceCell(sheet,c,v){let found=false;const out=sheet.replace(/<c\b[^>]*?\/>|<c\b[^>]*?(?<!\/)>(?:[\s\S]*?)<\/c>/g,old=>{const tag=old.slice(0,old.indexOf('>')).replace(/\/$/,'');if(!new RegExp('\\br="'+c+'"').test(tag))return old;found=true;const clean=tag.replace(/\s+t="[^"]*"/,'');return v===''?clean+'/>':typeof v==='number'?clean+'><v>'+v+'</v></c>':clean+' t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>';});if(!found)throw Error('Cellule absente : '+c);return out;}
async function makeMargin(d,asset,val,num){const path='xl/worksheets/sheet1.xml';const m=d.margin;const optional=x=>x==null||String(x).trim()===''?'':Number.isFinite(Number(x))?Number(x):(()=>{throw Error('Montant complémentaire invalide')})();const a=unzipSync(await asset('/templates/marge.xlsx'));let sh=strFromU8(a[path]);const n=k=>{if(m[k]===''||m[k]==null||!Number.isFinite(Number(m[k])))throw Error('Marge : '+k);return Number(m[k])};const date=val('date').split('/');const serial=(Date.UTC(+date[2],+date[1]-1,+date[0])-Date.UTC(1899,11,30))/86400000;
const v={D2:serial,G2:m.delivery||'',G3:val('commande'),C5:val('client'),C6:m.seller||'',H5:m.amc||'',J5:'',F6:m.model,B3:/^LEXUS\b/i.test(val('vehicule'))?'LEXUS':'TOYOTA',F8:n('catalogue'),F20:n('discount'),F21:n('mad'),F22:n('accessories'),F23:optional(m.broker),F24:n('transfer'),F26:n('rate')/100,E16:n('charte')/100,E17:n('other')/100,F32:m.finance||'',F34:m.lender||'',D59:optional(d.total),H59:optional(d.acompte),H62:optional(m.funded),D60:optional(m.debitAccessories),D61:optional(m.release),D62:optional(m.extraDebit),H60:optional(m.payments),H61:optional(m.trade)};for(let i=0;i<4;i++){v['F'+(11+i)]=n('aid'+i);v['C'+(11+i)]=m['label'+i]||'';}
for(const [c,x] of Object.entries(v)){sh=replaceCell(sh,c,x);}a[path]=strToU8(sh);return zipSync(a);}
function companyAddress(a){
 const clean=x=>String(x??'').trim();
 const cp=clean(a.code_postal),ville=clean(a.libelle_commune);
 let numero=[a.numero_voie,a.indice_repetition].map(clean).filter(Boolean).join(' '),voie=[a.type_voie,a.libelle_voie].map(clean).filter(Boolean).join(' ');
 if(!voie){let line=clean(a.geo_adresse||a.adresse);if(cp){const i=line.lastIndexOf(cp);if(i>=0)line=line.slice(0,i).trim();}const m=line.match(/^(\d+\s*(?:bis|ter|quater)?)(?:\s+)(.+)$/i);if(m){numero=m[1].trim();voie=m[2];}else voie=line;}
 return /^\d{5}$/.test(cp)&&ville&&voie?{numero,voie,cp,ville}:null;
}
async function lookupCompany(id,fetcher=fetch){
 let unavailable=false;
 for(const q of [id,id.slice(0,9)]){
  try{const r=await fetcher('https://recherche-entreprises.api.gouv.fr/search?q='+q+'&per_page=10',{headers:{Accept:'application/json'},signal:AbortSignal.timeout(8000)});if(!r.ok){unavailable=true;continue;}const j=await r.json();for(const e of j.results||[]){for(const a of [e.siege,...(e.matching_etablissements||[])]){if(String(a?.siret)===id){const address=companyAddress(a);if(address)return address;}}}}catch{unavailable=true;}
 }
 throw Error(unavailable?'Annuaire temporairement indisponible ou adresse non publiée':'Adresse de cet établissement non disponible');
}
export default {async fetch(req,env){try{
const u=new URL(req.url); if(!env.ACCESS_USER||!env.ACCESS_PASSWORD)return new Response('Configurer ACCESS_USER et ACCESS_PASSWORD avant utilisation.',{status:503});
if(req.headers.get('Authorization')!=='Basic '+btoa(env.ACCESS_USER+':'+env.ACCESS_PASSWORD))return new Response('Connexion requise',{status:401,headers:{'WWW-Authenticate':'Basic realm="SELLENS", charset="UTF-8"'}});
if(req.method==='POST'&&req.headers.get('Origin')!==u.origin)return json({error:'Origine refusée'},403);
if(u.pathname==='/api/cg-ai'&&req.method==='POST')return await readCG(req,env);
if(u.pathname==='/reprise'&&req.method==='POST')return await reprise(req,env);
if(u.pathname==='/api/non-gage'){
 if(req.method!=='POST')return json({error:'Méthode refusée'},405);
 if(!req.headers.get('Content-Type')?.startsWith('application/json'))return json({error:'JSON requis'},415);
 try{const raw=await req.text();if(raw.length>4096)return json({error:'Demande trop longue'},413);const d=JSON.parse(raw);if(d.confirm!==true)return json({error:'Autorisation requise'},400);return await obtain(d);}catch(e){return json({error:e instanceof Stop?e.code:'ERREUR_TECHNIQUE_SIV'},e instanceof Stop?e.status:502);}
}
if(u.pathname==='/campaigns'){
if(!env.DB)return json({error:'Base D1 non configurée'},503);
if(req.method==='GET'){
 const asset=await env.ASSETS.fetch(new Request(new URL('/commercial-historique.json',u)));
 if(!asset.ok)throw Error('Référentiel intégré indisponible');
 const bundled=await asset.json();
 const existing=(await env.DB.prepare('SELECT * FROM campaigns ORDER BY start DESC,id DESC').all()).results;
 const key=r=>JSON.stringify([r.model,r.code,r.kind,Number(r.value),r.start,r.end,r.source,r.conditions||'']);
 const known=new Set(existing.map(key));
 const missing=bundled.filter(r=>{const k=key(r);if(known.has(k))return false;known.add(k);return true;});
 for(let i=0;i<missing.length;i+=50){await env.DB.batch(missing.slice(i,i+50).map(r=>env.DB.prepare('INSERT INTO campaigns(model,code,kind,value,start,end,source,conditions) SELECT ?,?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM campaigns WHERE model=? AND code=? AND kind=? AND value=? AND start=? AND end=? AND source=? AND conditions=?)').bind(r.model,r.code,r.kind,Number(r.value),r.start,r.end,r.source,r.conditions||'',r.model,r.code,r.kind,Number(r.value),r.start,r.end,r.source,r.conditions||'')));}
 return json((await env.DB.prepare('SELECT * FROM campaigns ORDER BY start DESC,id DESC').all()).results);
}
if(req.method==='POST'){const rows=await req.json();if(!Array.isArray(rows)||rows.length>500)throw Error('Liste invalide');for(const r of rows){if(!r.model||!r.code||!r.source||!/^\d{4}-\d{2}-\d{2}$/.test(r.start)||!/^\d{4}-\d{2}-\d{2}$/.test(r.end)||r.end<r.start||!['rate','aid','charte'].includes(r.kind)||!Number.isFinite(Number(r.value))||Number(r.value)<0)throw Error('Campagne invalide');}await env.DB.batch(rows.map(r=>env.DB.prepare('INSERT INTO campaigns(model,code,kind,value,start,end,source,conditions) SELECT ?,?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM campaigns WHERE model=? AND code=? AND kind=? AND value=? AND start=? AND end=? AND source=? AND conditions=?)').bind(r.model,r.code,r.kind,Number(r.value),r.start,r.end,r.source,r.conditions||'',r.model,r.code,r.kind,Number(r.value),r.start,r.end,r.source,r.conditions||'')));return json({ok:true});}}
if(u.pathname==='/company'&&req.method==='GET'){const id=u.searchParams.get('siret')||'';if(!/^\d{14}$/.test(id))return json({error:'SIRET invalide'},400);try{return json(await lookupCompany(id));}catch(e){return json({error:e.message},404);}}
if(u.pathname==='/analyse')return json({error:'Analyse locale uniquement. Rechargez la page.'},410);
if(u.pathname==='/margin'&&req.method==='POST'){const d=await req.json();if(!d.margin||!d.client||!d.date||!d.vehicule)throw Error('Dossier marge incomplet');const val=k=>String(d[k]??'').slice(0,250);const num=k=>Number(d[k]||0);const asset=async p=>{const r=await env.ASSETS.fetch(new Request(new URL(p,u)));if(!r.ok)throw Error('Modèle indisponible');return new Uint8Array(await r.arrayBuffer())};return new Response(await makeMargin(d,asset,val,num),{headers:{'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Content-Disposition':'attachment; filename="Fiche_marge.xlsx"','Cache-Control':'no-store'}});}
if(['/documents','/single'].includes(u.pathname)&&req.method==='POST'){
const d=await req.json();if((!d.kind||d.kind==='mandate')&&(!d.voie||!/^\d{5}$/.test(String(d.cp||''))||!d.ville)&&/^\d{14}$/.test(String(d.siret||''))&&!['82787625100048','82787625100030'].includes(String(d.siret))){try{const address=await lookupCompany(String(d.siret));for(const k of ['numero','voie','cp','ville'])if(!String(d[k]||'').trim())d[k]=address[k]||'';}catch(e){if(d.kind==='mandate')return json({error:'Adresse SIRET '+d.siret+' : '+e.message},422);}}const val=k=>String(d[k]??'').slice(0,250),num=k=>{const n=Number(String(d[k]??0).replace(',','.'));if(!Number.isFinite(n))throw Error('Montant invalide : '+k);return n};if(!val('client')||!val('vehicule'))return json({error:'Client et véhicule requis'},400);const hasAddress=!!(val('voie')&&/^\d{5}$/.test(val('cp'))&&val('ville'));let mandate;
const asset=async p=>new Uint8Array(await (await env.ASSETS.fetch(new Request(new URL(p,u)))).arrayBuffer());if(hasAddress&&(!d.kind||d.kind==='mandate')){const pdf=await PDFDocument.load(await asset('/templates/mandat.pdf'));const page=pdf.getPages()[0],font=await pdf.embedFont(StandardFonts.Helvetica);page.drawRectangle({x:285,y:page.getHeight()-628,width:85,height:14,color:rgb(1,1,1)});
for(const [x,y,s] of [[111,162,val('client')],[105,208,val('numero')],[199,208,val('voie')],[105,254,val('cp')],[205,254,val('ville')],[450,254,'FRANCE'],[114,299,'NOVELLIPSE'],[405,301,'8 2 7 8 7 6 2 5 1 0 0 0 4 8'],[110,369,'Immatriculation véhicule neuf'],[118,427,/^LEXUS\b/i.test(val('vehicule'))?'LEXUS':'TOYOTA'],[135,478,val('vin_neuf')]])if(s)page.drawText(s.replace(/[^\x20-\x7e\u00a0-\u00ff]/g,' '),{x,y:page.getHeight()-y,size:9,font});
mandate=await pdf.save();}
if(d.kind==='margin'){if(!d.margin)throw Error('Marge indisponible');return new Response(await makeMargin(d,asset,val,num));}if(d.kind==='mandate'){if(!mandate)throw Error('Adresse complète manquante');return new Response(mandate);}const z=unzipSync(await asset('/templates/mad.xlsx'));const path='xl/worksheets/sheet1.xml';let sheet=strFromU8(z[path]);const values={A8:'Date : '+val('date'),E8:val('client'),A10:'VN – '+val('vehicule'),E46:'À Antibes le ',C38:num('cv')};
const round=n=>Math.round((n+Number.EPSILON)*100)/100;
let ht=0,ttc=0;
for(const [row,k] of [[14,'accessoires'],[16,'plaques'],[17,'bac'],[18,'club'],[19,'dossier'],[21,'roole'],[22,'traitement'],[23,'assurance']]){
 const t=num(k), h=round(k==='assurance'?t:t/1.2);
 values['D'+row]=t===0?'':h; values['F'+row]=t===0?'':t;
 if(t===0)values['A'+row]=''; else if(val('lib_'+k))values['A'+row]=val('lib_'+k);
 if(row===19&&t===0)values.A20=''; ht+=h;ttc+=t;
}
const additional=d.madExtras||[];if(!Array.isArray(additional)||additional.length>7)throw Error('MAD : plus de 7 accessoires supplémentaires ; modèle à étendre, aucun document tronqué.');
for(const [i,x] of additional.entries()){const row=24+i,t=Number(x.ttc),q=Number(x.qty);if(!String(x.label||'').trim()||!Number.isFinite(t)||!Number.isFinite(q)||q<=0)throw Error('Accessoire supplémentaire invalide');const h=round(x.exempt?t:t/1.2);values['A'+row]=String(x.label).slice(0,250)+(q!==1?' × '+q:'');values['D'+row]=h;values['F'+row]=t;ht+=h;ttc+=t;}
let extras=0;for(const [row,k] of [[35,'carburant'],[36,'redevance'],[37,'taxe'],[39,'cg']]){const t=num(k);values['F'+row]=t===0?'':t;if(t===0)values['A'+row]='';extras+=t;}
values.D33=round(ht);values.F33=round(ttc);values.F43=round(ttc+extras);
for(const [c,v] of Object.entries(values))sheet=replaceCell(sheet,c,v);z[path]=strToU8(sheet);const files={'02_MAD.xlsx':zipSync(z)};if(d.kind==='mad')return new Response(files['02_MAD.xlsx']);if(mandate)files['01_Mandat.pdf']=mandate;else files['Mandat_non_genere.txt']=strToU8('Adresse complète manquante : mandat non généré.');
if(d.margin)files['03_Fiche_marge.xlsx']=await makeMargin(d,asset,val,num);
if(Array.isArray(d.only))for(const k of Object.keys(files))if(!d.only.includes(k))delete files[k];const bundle=zipSync(files);return new Response(bundle,{headers:{'Content-Type':'application/zip','Content-Disposition':'attachment; filename="SELLENS_dossier.zip"','Cache-Control':'no-store'}});
}return env.ASSETS.fetch(req)}catch(e){return json({error:String(e.message||e)},500)}}};
