export function parseCG(raw){
 const text=raw.toUpperCase().replace(/[–—−]/g,'-').replace(/\r/g,'');
 const lines=text.split('\n').map(s=>s.trim()).filter(Boolean);
 const date=s=>s.match(/\b\d{2}[/.]\d{2}[/.]\d{4}\b/)?.[0].replaceAll('.','/')||'';
 const field=k=>{const re=new RegExp('(?:^|\\s)'+k.replaceAll('.','[., ]?')+'\\s*[):.-]?\\s+(.*)$');for(let i=0;i<lines.length;i++){const m=lines[i].match(re);if(m)return m[1].split(/\s+(?:[A-Z]\.\d|[A-Z]\s*:)\s*/)[0].trim()||lines[i+1]||'';}return ''};
 const plate=text.match(/\b([A-Z]{2})\s*[- ]\s*(\d{3})\s*[- ]\s*([A-Z]{2})\b/);const vin=text.match(/\b[A-HJ-NPR-Z0-9]{17}\b/g)||[];
 const formula=text.match(/\b20\d{2}\s*[A-Z]{2}\s*(?:\d\s*){5}\b/)?.[0].replace(/\s/g,'')||'';
 let name=field('C.1');const ni=lines.findIndex(x=>/^C[., ]?1\b/.test(x));if(ni>=0){for(const l of lines.slice(ni+1,ni+4)){if(/^C[., ]?\d|\d|PROPRIETAIRE/.test(l))break;if(/^[\p{L} '\-]+$/u.test(l))name+=' '+l;}}
 const ai=lines.findIndex(x=>/^C[., ]?3\b/.test(x));let address=ai>=0?lines.slice(ai,ai+5).join(' ').replace(/^C[., ]?3\s*/,''):'';const a=address.match(/\b(\d{1,5})\s+(?:(BIS|TER)\s+)?(RUE|ROUTE|RTE|CHEMIN|CHM|CH|AVENUE|AV|BOULEVARD|BD|ALLEE|IMPASSE|PLACE)\s+(.+?)\s+(\d{5})\s+([A-ZÀ-ÖØ-Ý '-]+?)(?=\s+D[., ]?1|$)/);
 const coupon=lines.findIndex(l=>formula&&l.replace(/\s/g,'').includes(formula));const prev=coupon>0?lines[coupon-1]:'';
 const v=field('E').match(/\b[A-HJ-NPR-Z0-9]{17}\b/)?.[0]||vin.find(x=>/[A-Z]/.test(x)&&/\d/.test(x))||'';
 return {plate:plate?plate.slice(1).join('-'):'',first:date(field('B'))||date(prev),name:name.trim(),number:a?.[1]||'',extension:a?.[2]||'',streetType:a?.[3]||'',street:a?.[4]||'',postal:a?.[5]||'',city:a?.[6]?.trim()||'',vin:v,brand:field('D.1'),type:field('D.2'),model:field('D.3').split(/\s+E\s+/)[0],genre:field('J.1').match(/\b(?:VP|CTTE|VASP|CAM|MOT|MTL)\b/)?.[0]||'',certificate:date(field('I'))||date(prev),formula};
}
