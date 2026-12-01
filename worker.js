import {PDFDocument, StandardFonts, rgb} from 'pdf-lib';
import {zipSync,unzipSync,strToU8,strFromU8} from 'fflate';
const keys='client numero voie cp ville date vehicule commande reprise immat mec vin_reprise date_cg titulaire cv accessoires plaques bac club dossier roole traitement assurance carburant redevance taxe cg lib_roole lib_traitement lib_assurance vin_neuf'.split(' ');
const json=(v,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'no-store'}});
function b64(a){let s='';for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode(...a.subarray(i,i+8192));return btoa(s)}
const xml=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
export default {async fetch(req,env){try{
const u=new URL(req.url); if(!env.ACCESS_USER||!env.ACCESS_PASSWORD)return new Response('Configurer ACCESS_USER et ACCESS_PASSWORD avant utilisation.',{status:503});
if(req.headers.get('Authorization')!=='Basic '+btoa(env.ACCESS_USER+':'+env.ACCESS_PASSWORD))return new Response('Connexion requise',{status:401,headers:{'WWW-Authenticate':'Basic realm="SELLENS", charset="UTF-8"'}});
if(req.method==='POST'&&req.headers.get('Origin')!==u.origin)return json({error:'Origine refusée'},403);
if(u.pathname==='/campaigns'){
if(!env.DB)return json({error:'Base D1 non configurée'},503);
if(req.method==='GET')return json((await env.DB.prepare('SELECT * FROM campaigns ORDER BY start DESC,id DESC').all()).results);
if(req.method==='POST'){const rows=await req.json();if(!Array.isArray(rows)||rows.length>500)throw Error('Liste invalide');for(const r of rows){if(!r.model||!r.code||!r.source||!/^\d{4}-\d{2}-\d{2}$/.test(r.start)||!/^\d{4}-\d{2}-\d{2}$/.test(r.end)||r.end<r.start||!['rate','aid','charte'].includes(r.kind)||!Number.isFinite(Number(r.value))||Number(r.value)<0)throw Error('Campagne invalide');}await env.DB.batch(rows.map(r=>env.DB.prepare('INSERT INTO campaigns(model,code,kind,value,start,end,source,conditions) SELECT ?,?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM campaigns WHERE model=? AND code=? AND kind=? AND value=? AND start=? AND end=? AND source=? AND conditions=?)').bind(r.model,r.code,r.kind,Number(r.value),r.start,r.end,r.source,r.conditions||'',r.model,r.code,r.kind,Number(r.value),r.start,r.end,r.source,r.conditions||'')));return json({ok:true});}}
if(u.pathname==='/analyse')return json({error:'Analyse locale uniquement. Rechargez la page.'},410);
if(u.pathname==='/documents'&&req.method==='POST'){
const d=await req.json();const val=k=>String(d[k]??'').slice(0,250),num=k=>{const n=Number(String(d[k]??0).replace(',','.'));if(!Number.isFinite(n))throw Error('Montant invalide : '+k);return n};if(!val('client')||!val('vehicule')||!val('voie')||!/^\d{5}$/.test(val('cp'))||!val('ville'))return json({error:'Client, véhicule et adresse complète requis'},400);
const asset=async p=>new Uint8Array(await (await env.ASSETS.fetch(new Request(new URL(p,u)))).arrayBuffer());const pdf=await PDFDocument.load(await asset('/templates/mandat.pdf'));const page=pdf.getPages()[0],font=await pdf.embedFont(StandardFonts.Helvetica);page.drawRectangle({x:285,y:page.getHeight()-628,width:85,height:14,color:rgb(1,1,1)});
for(const [x,y,s] of [[111,162,val('client')],[105,208,val('numero')],[199,208,val('voie')],[105,254,val('cp')],[205,254,val('ville')],[450,254,'FRANCE'],[114,299,'NOVELLIPSE'],[405,301,'8 2 7 8 7 6 2 5 1 0 0 0 4 8'],[110,369,'Immatriculation véhicule neuf'],[118,427,/^LEXUS\b/i.test(val('vehicule'))?'LEXUS':'TOYOTA'],[135,478,val('vin_neuf')]])if(s)page.drawText(s.replace(/[^\x20-\x7e\u00a0-\u00ff]/g,' '),{x,y:page.getHeight()-y,size:9,font});
const z=unzipSync(await asset('/templates/mad.xlsx'));const path='xl/worksheets/sheet1.xml';let sheet=strFromU8(z[path]);const values={A8:'Date : '+val('date'),E8:val('client'),A10:'VN – '+val('vehicule'),E46:'À Antibes le ',C38:num('cv')};
const round=n=>Math.round((n+Number.EPSILON)*100)/100;
let ht=0,ttc=0;
for(const [row,k] of [[14,'accessoires'],[16,'plaques'],[17,'bac'],[18,'club'],[19,'dossier'],[21,'roole'],[22,'traitement'],[23,'assurance']]){
 const t=num(k), h=round(k==='assurance'?t:t/1.2);
 values['D'+row]=t===0?'':h; values['F'+row]=t===0?'':t;
 if(t===0)values['A'+row]=''; else if(val('lib_'+k))values['A'+row]=val('lib_'+k);
 if(row===19&&t===0)values.A20=''; ht+=h;ttc+=t;
}
let extras=0;for(const [row,k] of [[35,'carburant'],[36,'redevance'],[37,'taxe'],[39,'cg']]){const t=num(k);values['F'+row]=t===0?'':t;if(t===0)values['A'+row]='';extras+=t;}
values.D33=round(ht);values.F33=round(ttc);values.F43=round(ttc+extras);
for(const [c,v] of Object.entries(values)){const re=new RegExp('<c\\b(?=[^>]*\\br="'+c+'")[^>]*(?:/>|>[\\s\\S]*?</c>)');if(!re.test(sheet))throw Error('Cellule absente : '+c);sheet=sheet.replace(re,m=>{const tag=m.split('>')[0].replace(/\/$/,'').replace(/\s+t="[^"]*"/,'');return tag+(typeof v==='string'?' t="inlineStr"><is><t>'+xml(v)+'</t></is></c>':'><v>'+v+'</v></c>')})}z[path]=strToU8(sheet);const files={'01_Mandat.pdf':await pdf.save(),'02_MAD.xlsx':zipSync(z)};
if(d.margin){const m=d.margin;const a=unzipSync(await asset('/templates/marge.xlsx'));let sh=strFromU8(a[path]);const n=k=>{if(m[k]===''||m[k]==null||!Number.isFinite(Number(m[k])))throw Error('Marge : '+k);return Number(m[k])};const date=val('date').split('/');const serial=(Date.UTC(+date[2],+date[1]-1,+date[0])-Date.UTC(1899,11,30))/86400000;
const v={D2:serial,G2:m.delivery||'',G3:val('commande'),C5:val('client'),C6:m.seller||'',H5:m.amc||'',J5:'',F6:m.model,B3:'TOYOTA',F8:n('catalogue'),F20:n('discount'),F21:n('mad'),F22:n('accessories'),F23:0,F24:n('transfer'),F26:n('rate')/100,E16:n('charte')/100,E17:n('other')/100,F32:m.finance||'',F34:m.lender||'',D59:num('total'),H59:num('acompte'),H62:n('funded'),D60:0,D61:0,D62:0,H60:0,H61:n('trade'),B38:'Informations : '};for(let i=0;i<4;i++){v['F'+(11+i)]=n('aid'+i);v['C'+(11+i)]=m['label'+i]||'';}
for(const [c,x] of Object.entries(v)){const re=new RegExp('<c\\b(?=[^>]*\\br="'+c+'")[^>]*(?:/>|>[\\s\\S]*?</c>)');if(!re.test(sh))throw Error('Cellule navette absente : '+c);sh=sh.replace(re,old=>{const tag=old.split('>')[0].replace(/\/$/,'').replace(/\s+t="[^"]*"/,'');return tag+(typeof x==='number'?'><v>'+x+'</v></c>':' t="inlineStr"><is><t>'+xml(x)+'</t></is></c>')})}a[path]=strToU8(sh);files['03_Fiche_marge.xlsx']=zipSync(a);}
const bundle=zipSync(files);return new Response(bundle,{headers:{'Content-Type':'application/zip','Content-Disposition':'attachment; filename="SELLENS_dossier.zip"','Cache-Control':'no-store'}});
}return env.ASSETS.fetch(req)}catch(e){return json({error:String(e.message||e)},500)}}};
