// Only the public entry page gets a fallback. Never cache or replay requests.
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()))
self.addEventListener('fetch',event=>{
  const request=event.request
  if(request.method!=='GET'||request.mode!=='navigate')return
  const url=new URL(request.url)
  if(url.origin!==self.location.origin||!['/','/index.html'].includes(url.pathname))return
  event.respondWith(fetch(request,{cache:'no-store'}).catch(()=>new Response(`<!doctype html>
<html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Connexion indisponible · ImmoVia</title>
<style>
body{min-height:100dvh;display:grid;place-items:center;margin:0;background:#f6f8fa;color:#162438;font:16px/1.6 system-ui}
main{max-width:25rem;background:white;padding:2rem;margin:1rem;border-radius:1rem;box-shadow:0 5px 25px #1026340a}
strong{color:#007d58;font-size:1.25rem}h1{font-size:1.45rem;line-height:1.25}p{color:#526075}
button{background:#007d58;color:white;font:inherit;font-weight:600;border:0;border-radius:.6rem;padding:.65rem 1.2rem;cursor:pointer}
</style><main><strong>ImmoVia</strong><h1>Connexion indisponible</h1>
<p>Vérifiez votre réseau et la disponibilité du serveur. Une connexion est nécessaire pour accéder à votre espace.</p>
<form action="/"><button>Réessayer</button></form></main></html>`,{
    status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}
  })))
})
