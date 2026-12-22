(() => {
    'use strict';
    const $=id=>document.getElementById(id), C=window.ZirqelonCatalog, DB=window.ZirqelonDB;
    let published=null, draft=null, editing=null, ready=false, revision=0, busy=false;
    const serialize=d=>JSON.stringify(C.validate(d),null,2)+'\n';
    const clone=x=>JSON.parse(JSON.stringify(x));
    const changed=()=>published&&draft&&serialize(draft)!==serialize(published);
    function say(message,error=false){$('status').textContent=message;$('status').classList.toggle('error',error);}
    function requireReady(){if(!ready||busy)throw new Error('El panel no está disponible.');}
    function setTools(enabled){['newProduct','publishCatalog','downloadCatalog','resetDraft'].forEach(id=>$(id).disabled=!enabled);}
    function loginSay(message,error=false){$('loginStatus').textContent=message;$('loginStatus').classList.toggle('error',error);$('loginStatus').hidden=!message;}
    function clearPanel(){ready=false;busy=false;draft=null;published=null;revision=0;editing=null;$('productRows').replaceChildren();$('productForm').reset();$('editPanel').hidden=true;$('dashboard').hidden=true;$('dashboard').inert=false;$('loginPanel').hidden=false;setTools(false);$('adminPassword').value='';}
    function button(text,fn,extra='secondary') {const b=document.createElement('button');b.type='button';b.className='action small '+extra;b.textContent=text;b.addEventListener('click',fn);return b;}
    function labelPrice(p){return p.promo?C.money(p.promo.current)+' · Oferta':p.priceText;}
    function draw(){
        $('totalProducts').textContent=draft.products.length;
        $('activeProducts').textContent=draft.products.filter(p=>p.active).length;
        $('promoProducts').textContent=draft.products.filter(p=>p.active&&p.promo).length;
        $('draftState').textContent=changed()?'Borrador sin publicar':'Catálogo publicado';$('publishCatalog').disabled=!changed()||busy;
        $('productRows').replaceChildren();
        for(const p of draft.products){
            const row=document.createElement('article');row.className='item'+(p.active?'':' hidden-product');
            const im=document.createElement('img');im.src=p.image;im.alt=p.alt;im.loading='lazy';
            const copy=document.createElement('div');copy.className='item-copy';
            const name=document.createElement('strong');name.textContent=p.title;
            const price=document.createElement('small');price.textContent=labelPrice(p);
            const state=document.createElement('small');state.textContent=p.active?'Visible':'Oculto';
            const code=document.createElement('small');code.textContent='Código: '+p.code;
            copy.append(name,code,price,state);
            const actions=document.createElement('div');actions.className='item-actions';
            actions.append(button('Editar',()=>openEditor(p.id)),button(p.active?'Ocultar':'Mostrar',()=>toggle(p.id)),button('Quitar',()=>remove(p.id),'danger'));
            row.append(im,copy,actions);$('productRows').append(row);
        }
        if(!draft.products.length){const p=document.createElement('p');p.className='muted';p.textContent='No hay productos. Añade uno para comenzar.';$('productRows').append(p);}
    }
    function update(next,message){draft=C.validate(next);draw();say(message+' Los cambios aún no están publicados.');}
    function toggle(id){try{requireReady();const next=clone(draft);const p=next.products.find(p=>p.id===id);p.active=!p.active;if(p.active&&p.promo?.featured&&next.products.some(q=>q.id!==p.id&&q.active&&q.promo?.featured))p.promo.featured=false;update(next,p.active?'Producto visible en el borrador.':'Producto oculto en el borrador.');if(editing===id)openEditor(id);}catch(e){say(e.message,true)}}
    function remove(id){try{requireReady();const p=draft.products.find(p=>p.id===id);if(!confirm('¿Quitar '+p.title+' del borrador? No se modifica la web hasta publicar.'))return;const next=clone(draft);next.products=next.products.filter(p=>p.id!==id);update(next,'Producto retirado del borrador.');if(editing===id)openEditor(null);}catch(e){say(e.message,true)}}
    function promoFields(){const enabled=$('usePromo').checked;$('promoFields').hidden=!enabled;['oldPrice','newPrice'].forEach(id=>{$(id).disabled=!enabled;$(id).required=enabled});$('featurePromo').disabled=!enabled;}
    function openEditor(id){
        if(!ready)return;editing=id;const p=id?draft.products.find(x=>x.id===id):null;
        $('productForm').reset();$('editorHeading').textContent=p?'Editar producto':'Nuevo producto';$('editMode').textContent=p?'EDITANDO':'NUEVO';
        $('name').value=p?.title||'';$('detailTitle').value=p?.detailTitle||'';$('teaser').value=p?.teaser||'';$('description').value=p?.description||'';$('priceText').value=p?.priceText||'';$('image').value=p?.image||'';$('alt').value=p?.alt||'';
        $('active').checked=p?.active??true;$('usePromo').checked=Boolean(p?.promo);$('oldPrice').value=p?.promo?.old??'';$('newPrice').value=p?.promo?.current??'';$('featurePromo').checked=p?.promo?.featured??false;promoFields();
        $('editPanel').hidden=false;$('editPanel').scrollIntoView({block:'nearest',behavior:'smooth'});
    }
    $('uploadImage').addEventListener('click',async()=>{
        if(!ready||busy)return;
        const file=$('imageFile').files[0];
        busy=true;$('dashboard').inert=true;say('Subiendo imagen…');
        try{
            $('image').value=await DB.uploadImage(file);$('imageFile').value='';
            say('Imagen cargada. Guarda el producto y publica el catálogo para que aparezca en la web.');
        }catch(e){say(e.message,true);}
        finally{busy=false;$('dashboard').inert=false;}
    });
    $('usePromo').addEventListener('change',promoFields);$('newProduct').addEventListener('click',()=>openEditor(null));
    $('cancelEdit').addEventListener('click',()=>{$('editPanel').hidden=true;editing=null;});
    $('productForm').addEventListener('submit',event=>{
        event.preventDefault();
        try{requireReady();const next=clone(draft);
            const p={id:editing||('producto-'+crypto.randomUUID()),title:$('name').value.trim(),detailTitle:$('detailTitle').value.trim(),teaser:$('teaser').value.trim(),description:$('description').value.trim(),priceText:$('priceText').value.trim(),image:$('image').value.trim(),alt:$('alt').value.trim(),active:$('active').checked,promo:$('usePromo').checked?{old:Number($('oldPrice').value),current:Number($('newPrice').value),featured:$('featurePromo').checked}:null};
            const previous=next.products.find(x=>x.id===p.id);
            if(previous){p.code=previous.code;if(p.promo&&previous.promo?.label)p.promo.label=previous.promo.label;}
            if(p.promo?.featured&&p.active)for(const q of next.products)if(q.id!==p.id&&q.promo)q.promo.featured=false;
            const i=next.products.findIndex(x=>x.id===p.id);if(i<0)next.products.push(p);else next.products[i]=p;
            update(next,'Producto guardado.');openEditor(p.id);
        }catch(e){say(e.message,true)}
    });
    $('publishCatalog').addEventListener('click',async()=>{
        if(!ready||busy||!changed())return;
        if(!confirm('¿Publicar estos cambios en el catálogo visible para todos los clientes?'))return;
        const snapshot=C.validate(draft);
        busy=true;$('dashboard').inert=true;$('publishCatalog').disabled=true;say('Publicando catálogo…');
        try{
            const result=await DB.publish(snapshot,revision);
            published=C.validate(result.catalog);draft=clone(published);revision=result.revision;
            say('Catálogo publicado. Ya está disponible para los visitantes.');
        }catch(e){say(e.message,true);}
        finally{busy=false;$('dashboard').inert=false;draw();}
    });
    $('downloadCatalog').addEventListener('click',()=>{
        try{requireReady();const url=URL.createObjectURL(new Blob([serialize(draft)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='catalogo.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);say('Respaldo del borrador preparado.');}catch(e){say(e.message,true)}
    });
    $('resetDraft').addEventListener('click',()=>{if(!ready||busy)return;if(changed()&&!confirm('¿Descartar tus cambios sin publicar?'))return;draft=clone(published);draw();$('editPanel').hidden=true;editing=null;say('Catálogo publicado restaurado en el panel.');});
    $('loginForm').addEventListener('submit',async event=>{
        event.preventDefault();
        const password=$('adminPassword').value;
        $('adminPassword').value='';$('loginButton').disabled=true;loginSay('Comprobando contraseña…');
        try{
            const result=await DB.login(password);
            published=C.validate(result.catalog);draft=clone(published);revision=result.revision;ready=true;
            $('loginPanel').hidden=true;$('dashboard').hidden=false;setTools(true);draw();say('Sesión de administrador activa.');
        }catch(e){await DB.logout();clearPanel();loginSay('No se pudo acceder. Comprueba la contraseña o el estado de la conexión.',true);}
        finally{$('loginButton').disabled=false;}
    });
    $('logoutButton').addEventListener('click',async()=>{
        if(changed()&&!confirm('¿Cerrar sesión y descartar los cambios sin publicar?'))return;
        clearPanel();loginSay('Sesión cerrada.');await DB.logout();
    });
    $('recoverButton').addEventListener('click',async()=>{
        $('recoverButton').disabled=true;
        try{await DB.recover();loginSay('Solicitud de recuperación aceptada. Revisa Recibidos, Spam y Todos de tu correo ZIRQELON.');}
        catch(e){loginSay(e.message||'No se pudo enviar el enlace. Revisa la configuración de Supabase.',true);}
        finally{$('recoverButton').disabled=false;}
    });
    function recoverySay(message,error=false){$('recoveryStatus').textContent=message;$('recoveryStatus').classList.toggle('error',error);$('recoveryStatus').hidden=false;}
    $('recoveryForm').addEventListener('submit',async event=>{
        event.preventDefault();
        const password=$('newPassword').value,confirmation=$('confirmPassword').value;
        if(password.length<10||password!==confirmation){recoverySay('Las contraseñas deben coincidir y tener al menos 10 caracteres.',true);return;}
        $('newPassword').value='';$('confirmPassword').value='';$('savePassword').disabled=true;
        try{await DB.changePassword(password);await DB.logout();$('recoveryPanel').hidden=true;clearPanel();loginSay('Contraseña configurada. Inicia sesión con tu nueva clave.');}
        catch(e){recoverySay('No se pudo guardar la contraseña. Solicita un nuevo enlace si expiró.',true);}
        finally{$('savePassword').disabled=false;}
    });
    window.addEventListener('beforeunload',event=>{if(changed()){event.preventDefault();event.returnValue='';}});
    clearPanel();
    $('loginButton').disabled=true;$('recoverButton').disabled=true;
    DB.recovery().then(active=>{
        if(active){$('loginPanel').hidden=true;$('recoveryPanel').hidden=false;}
    }).catch(()=>loginSay('El enlace de recuperación ya no es válido. Solicita otro.',true)).finally(()=>{$('loginButton').disabled=false;$('recoverButton').disabled=false;});
})();
