(() => {
    'use strict';
    const $=id=>document.getElementById(id), C=window.ZirqelonCatalog, key='zirqelon-admin-draft-v1';
    let published=null, draft=null, editing=null, ready=false;
    const serialize=d=>JSON.stringify(C.validate(d),null,2)+'\n';
    const clone=x=>JSON.parse(JSON.stringify(x));
    const changed=()=>published&&draft&&serialize(draft)!==serialize(published);
    function say(message,error=false){$('status').textContent=message;$('status').classList.toggle('error',error);}
    function getStored(){try{return JSON.parse(localStorage.getItem(key)||'null');}catch{return null}}
    function clearStored(){try{localStorage.removeItem(key)}catch{}}
    function persist(){try{if(changed())localStorage.setItem(key,JSON.stringify({base:serialize(published),catalog:draft}));else clearStored();}catch{say('No se pudo guardar el borrador en este navegador; descárgalo antes de salir.',true)}}
    function requireReady(){if(!ready)throw new Error('Espera a que cargue el catálogo publicado.');}
    function setTools(enabled){['newProduct','copyCatalog','downloadCatalog','resetDraft'].forEach(id=>$(id).disabled=!enabled);}
    function button(text,fn,extra='secondary') {const b=document.createElement('button');b.type='button';b.className='action small '+extra;b.textContent=text;b.addEventListener('click',fn);return b;}
    function labelPrice(p){return p.promo?C.money(p.promo.current)+' · Oferta':p.priceText;}
    function draw(){
        $('totalProducts').textContent=draft.products.length;
        $('activeProducts').textContent=draft.products.filter(p=>p.active).length;
        $('promoProducts').textContent=draft.products.filter(p=>p.active&&p.promo).length;
        $('draftState').textContent=changed()?'Borrador sin publicar':'Catálogo publicado';
        $('productRows').replaceChildren();
        for(const p of draft.products){
            const row=document.createElement('article');row.className='item'+(p.active?'':' hidden-product');
            const im=document.createElement('img');im.src=p.image;im.alt=p.alt;im.loading='lazy';
            const copy=document.createElement('div');copy.className='item-copy';
            const name=document.createElement('strong');name.textContent=p.title;
            const price=document.createElement('small');price.textContent=labelPrice(p);
            const state=document.createElement('small');state.textContent=p.active?'Visible':'Oculto';
            copy.append(name,price,state);
            const actions=document.createElement('div');actions.className='item-actions';
            actions.append(button('Editar',()=>openEditor(p.id)),button(p.active?'Ocultar':'Mostrar',()=>toggle(p.id)),button('Quitar',()=>remove(p.id),'danger'));
            row.append(im,copy,actions);$('productRows').append(row);
        }
        if(!draft.products.length){const p=document.createElement('p');p.className='muted';p.textContent='No hay productos. Añade uno para comenzar.';$('productRows').append(p);}
    }
    function update(next,message){draft=C.validate(next);persist();draw();say(message+' Los cambios aún no están publicados.');}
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
    $('usePromo').addEventListener('change',promoFields);$('newProduct').addEventListener('click',()=>openEditor(null));
    $('cancelEdit').addEventListener('click',()=>{$('editPanel').hidden=true;editing=null;});
    $('productForm').addEventListener('submit',event=>{
        event.preventDefault();
        try{requireReady();const next=clone(draft);
            const p={id:editing||('producto-'+crypto.randomUUID()),title:$('name').value.trim(),detailTitle:$('detailTitle').value.trim(),teaser:$('teaser').value.trim(),description:$('description').value.trim(),priceText:$('priceText').value.trim(),image:$('image').value.trim(),alt:$('alt').value.trim(),active:$('active').checked,promo:$('usePromo').checked?{old:Number($('oldPrice').value),current:Number($('newPrice').value),featured:$('featurePromo').checked}:null};
            if(p.promo?.featured&&p.active)for(const q of next.products)if(q.id!==p.id&&q.promo)q.promo.featured=false;
            const i=next.products.findIndex(x=>x.id===p.id);if(i<0)next.products.push(p);else next.products[i]=p;
            update(next,'Producto guardado.');openEditor(p.id);
        }catch(e){say(e.message,true)}
    });
    $('copyCatalog').addEventListener('click',async()=>{
        try{requireReady();await navigator.clipboard.writeText(serialize(draft));say('Catálogo copiado. Abre GitHub, reemplaza el contenido de catalogo.json y confirma los cambios.');}
        catch(e){say('No fue posible copiar. Usa Descargar respaldo para obtener catalogo.json.',true)}
    });
    $('downloadCatalog').addEventListener('click',()=>{
        try{requireReady();const url=URL.createObjectURL(new Blob([serialize(draft)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='catalogo.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);say('Respaldo del borrador preparado.');}catch(e){say(e.message,true)}
    });
    $('resetDraft').addEventListener('click',()=>{if(!ready)return;if(changed()&&!confirm('¿Descartar tus cambios locales sin publicar?'))return;draft=clone(published);clearStored();draw();$('editPanel').hidden=true;editing=null;say('Catálogo publicado restaurado en el panel.');});
    setTools(false);$('editPanel').hidden=true;
    C.load().then(data=>{
        published=data;draft=clone(data);ready=true;setTools(true);
        const stored=getStored();
        if(stored){try{const prev=C.validate(stored.catalog);if(serialize(prev)===serialize(data))clearStored();else if(stored.base===serialize(data)){draft=prev;say('Borrador local recuperado. Todavía no se ha publicado.');}else if(confirm('El catálogo publicado cambió desde tu último borrador. ¿Quieres conservar el borrador anterior?')){draft=prev;say('Borrador anterior recuperado. Revisa los cambios para evitar reemplazar modificaciones recientes.',true);}else clearStored();}catch{clearStored()}}
        draw();if(!changed())say('Catálogo publicado cargado. Los cambios se publican desde GitHub.');
    }).catch(e=>say('No se pudo cargar el catálogo: '+e.message,true));
})();
