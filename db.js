(() => {
  'use strict';
  const config = window.ZIRQELON_DB_CONFIG;
  let session = null;
  let generation = 0;
  let refreshing = null;
  const validKey = k => typeof k === 'string' && /^sb_publishable_[A-Za-z0-9_-]+$/.test(k);
  function ensureConfig() {
    if (!config || !validKey(config.key) || !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(config.url)) throw new Error('La conexión con la base de datos aún no está configurada.');
  }
  async function request(path, {method='GET', body, rawBody, token, headers={}, timeoutMs=12000}={}) {
    ensureConfig();
    const controller = new AbortController();
    const timeout = setTimeout(()=>controller.abort(),timeoutMs);
    try {
      const response = await fetch(config.url+path,{
        method, cache:'no-store', signal:controller.signal,
        headers:{apikey:config.key, ...headers, ...(token?{Authorization:'Bearer '+token}:{}),...(body!==undefined?{'Content-Type':'application/json'}:{})},
        ...(rawBody!==undefined?{body:rawBody}:body===undefined?{}:{body:JSON.stringify(body)})
      });
      if(!response.ok) {
        let detail={};
        try{detail=JSON.parse(await response.text());}catch{}
        const code=String(detail.error_code||detail.code||'');
        const reason=code==='email_address_not_authorized'?'Supabase no autoriza el envío a este correo. Revisa el equipo de la organización o su configuración SMTP.':
          code==='over_email_send_rate_limit'||response.status===429?'Límite de correos alcanzado. Espera antes de solicitar otro enlace.':
          response.status===401?'La sesión no es válida.':'No se pudo completar la operación en Supabase.';
        const error=new Error(reason);error.status=response.status;error.code=code;throw error;
      }
      if(response.status===204)return null;
      const raw=await response.text();
      return raw?JSON.parse(raw):null;
    } catch(e) {if(e.name==='AbortError')throw new Error('Tiempo de espera agotado. Intenta nuevamente.');throw e;}
    finally {clearTimeout(timeout);}
  }
  function capture(data, expectedGeneration) {
    if (generation!==expectedGeneration) throw new Error('Sesión cerrada.');
    if (!data || typeof data.access_token!=='string'||typeof data.refresh_token!=='string')throw new Error('Inicio de sesión inválido.');
    session={access:data.access_token,refresh:data.refresh_token,expires:Date.now()+Math.max(0,Number(data.expires_in)||3600)*1000};
  }
  async function token() {
    if (!session)throw new Error('Inicia sesión para continuar.');
    if(Date.now()<session.expires-60000)return session.access;
    if(!refreshing) {
      const g=generation, refresh=session.refresh;
      refreshing=request('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:refresh}}).then(d=>capture(d,g)).catch(e=>{if(g===generation)session=null;throw e;}).finally(()=>{refreshing=null;});
    }
    await refreshing;
    if(!session)throw new Error('La sesión ha caducado.');
    return session.access;
  }
  async function adminCatalog() {
    const data=await request('/rest/v1/zirqelon_catalogo?id=eq.1&select=catalogo,revision',{token:await token()});
    if(!Array.isArray(data)||data.length!==1||!Number.isSafeInteger(data[0].revision))throw new Error('Esta cuenta no tiene permisos de administración.');
    return {catalog:data[0].catalogo,revision:data[0].revision};
  }
  async function login(password) {
    generation++; const g=generation;session=null;
    try {
      const data=await request('/auth/v1/token?grant_type=password',{method:'POST',body:{email:config.adminEmail,password}});
      capture(data,g); return await adminCatalog();
    } catch(e) {if(g===generation)session=null;throw e;}
  }
  async function logout() {
    const access=session?.access; generation++;session=null;refreshing=null;
    if(access)await request('/auth/v1/logout?scope=local',{method:'POST',token:access}).catch(()=>{});
  }
  async function publish(catalog, revision) {
    if(!Number.isSafeInteger(revision)||revision<1)throw new Error('Versión inválida.');
    const data=await request('/rest/v1/zirqelon_catalogo?id=eq.1&revision=eq.'+revision+'&select=catalogo,revision',{
      method:'PATCH',token:await token(),headers:{Prefer:'return=representation'},
      body:{catalogo:catalog,revision:revision+1}
    });
    if(!Array.isArray(data)||data.length!==1||data[0].revision!==revision+1)throw new Error('El catálogo cambió o ya no tienes permiso. Cierra sesión y vuelve a entrar antes de publicar.');
    return {catalog:data[0].catalogo,revision:data[0].revision};
  }
  const redirectTo='https://zirqelon.github.io/gestion.html';
  async function recover() {
    await request('/auth/v1/recover?redirect_to='+encodeURIComponent(redirectTo),{method:'POST',body:{email:config.adminEmail}});
  }
  async function recovery() {
    const params=new URLSearchParams(location.hash.slice(1));
    const access=params.get('access_token'), refresh=params.get('refresh_token'), type=params.get('type');
    if(!access&&!refresh)return false;
    // Elimina inmediatamente las credenciales de la barra de direcciones.
    history.replaceState(null,'',location.pathname+location.search);
    if(!['recovery','signup','magiclink','email'].includes(type)||!access||!refresh)throw new Error('Enlace de recuperación inválido.');
    generation++;const g=generation;
    try {
      capture({access_token:access,refresh_token:refresh,expires_in:Number(params.get('expires_in'))||3600},g);
      await adminCatalog();return true;
    } catch(e) {session=null;throw e;}
  }
  async function changePassword(password) {
    await request('/auth/v1/user',{method:'PUT',token:await token(),body:{password}});
  }
  async function uploadImage(file) {
    const ext={'image/png':'png','image/jpeg':'jpg','image/webp':'webp'}[file?.type];
    if(!ext||!file.size||file.size>5242880)throw new Error('Selecciona una imagen JPG, PNG o WebP de hasta 5 MB.');
    const path=crypto.randomUUID()+'.'+ext;
    await request('/storage/v1/object/zirqelon-product-images/'+path,{
      method:'POST',token:await token(),rawBody:file,
      headers:{'Content-Type':file.type,'x-upsert':'false'}
    });
    return config.url+'/storage/v1/object/public/zirqelon-product-images/'+path;
  }
  const loadPublic = async () => {
    const rows = await request('/rest/v1/zirqelon_catalogo_publico?id=eq.1&select=catalogo',{timeoutMs:4500});
    if (!Array.isArray(rows)||rows.length!==1) throw new Error('No se encontró el catálogo público.');
    return rows[0].catalogo;
  };
  window.ZirqelonDB=Object.freeze({loadPublic,login,logout,adminCatalog,publish,recover,recovery,changePassword,uploadImage});
})();
