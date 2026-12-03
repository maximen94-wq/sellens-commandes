const upstream = 'https://sellens-commandes.maximen94.workers.dev';
export default async function(request) {
 const url = new URL(request.url);
 const target = new URL(url.pathname + url.search, upstream);
 if(target.origin !== upstream) return new Response('Adresse refusée',{status:400});
 const headers = new Headers();
 for(const name of ['authorization','content-type','accept']) { const v=request.headers.get(name); if(v) headers.set(name,v); }
 if(request.method==='POST') {
   if(request.headers.get('origin')!==url.origin) return new Response('Origine refusée',{status:403});
   headers.set('origin',upstream);
 }
 try {
  const response=await fetch(target,{method:request.method,headers,body:['GET','HEAD'].includes(request.method)?undefined:await request.arrayBuffer(),redirect:'manual'});
  const out=new Headers(response.headers); for(const k of ['content-encoding','content-length','transfer-encoding','connection'])out.delete(k);
  out.set('cache-control','no-store');
  return new Response(response.body,{status:response.status,headers:out});
 } catch {return new Response('Serveur SELLENS indisponible',{status:502});}
}
export const config={path:'/*'};
