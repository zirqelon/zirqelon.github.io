/* Catálogo compartido de ZIRQELON. Los cambios públicos se publican mediante GitHub. */
(() => {
    'use strict';
    const money = amount => 'S/ ' + new Intl.NumberFormat('en-US', {maximumFractionDigits: 2}).format(amount);
    function cleanString(x, name, limit, optional=false) {
        if (typeof x !== 'string' || (!optional && !x.trim()) || x.length > limit) throw new Error('Campo inválido: ' + name);
        return x.trim();
    }
    function safeImage(path) {
        const s = cleanString(path, 'imagen', 800);
        if (/^(?:[a-z]+:|\/\/)/i.test(s) && !s.startsWith('https://')) throw new Error('La imagen debe usar HTTPS o una ruta relativa.');
        if (s.includes('\\') || /(^|\/)\.\.(\/|$)/.test(s)) throw new Error('Ruta de imagen inválida.');
        const url = new URL(s, location.href);
        if (!(url.origin === location.origin || url.protocol === 'https:') || url.username || url.password) throw new Error('Dirección de imagen inválida.');
        return s;
    }
    function validate(catalog) {
        if (!catalog || catalog.version !== 1 || !Array.isArray(catalog.products) || catalog.products.length > 200) throw new Error('Formato de catálogo inválido.');
        const ids = new Set();
        let featured = 0;
        const products = catalog.products.map(p => {
            if (!p || typeof p !== 'object') throw new Error('Producto inválido.');
            const id = cleanString(p.id,'identificador',80);
            if (!/^[a-z0-9-]+$/.test(id) || ids.has(id)) throw new Error('Identificador duplicado o inválido.');
            ids.add(id);
            if (typeof p.active !== 'boolean') throw new Error('Visibilidad inválida.');
            let promo = null;
            if (p.promo !== null && p.promo !== undefined) {
                const {old,current,featured:show} = p.promo;
                if (![old,current].every(n => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 100000000) || old <= current || typeof show !== 'boolean') throw new Error('El precio anterior debe ser mayor al precio de oferta.');
                promo = {old,current,featured:show};
                if (show && p.active) featured++;
            }
            return {id,title:cleanString(p.title,'nombre',120),detailTitle:cleanString(p.detailTitle,'título de detalle',120),
                teaser:cleanString(p.teaser,'resumen',400),description:cleanString(p.description,'descripción',2000),
                priceText:cleanString(p.priceText,'precio',120),image:safeImage(p.image),alt:cleanString(p.alt,'texto alternativo',120),
                active:p.active,promo};
        });
        if (featured > 1) throw new Error('Solo una promoción puede mostrarse al entrar a la web.');
        return {version:1,products};
    }
    async function load() {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 4500);
        try {
            const r = await fetch('catalogo.json',{cache:'no-store',signal:controller.signal});
            if (!r.ok) throw new Error('No se pudo cargar el catálogo publicado.');
            return validate(await r.json());
        } finally { clearTimeout(timeout); }
    }
    function node(tag,css,text) {
        const n=document.createElement(tag); if(css)n.className=css; if(text!==undefined)n.textContent=text; return n;
    }
    function promoText(p) {
        return 'Gran descuento · Antes '+money(p.old)+' · Ahora '+money(p.current)+' · Ahorra '+money(p.old-p.current);
    }
    function renderStore(catalog) {
        const grid=document.querySelector('.services-grid'); if(!grid)throw new Error('No se encontró el catálogo.');
        const data=validate(catalog), cards=[];
        for(const p of data.products.filter(p=>p.active)) {
            const card=node('article','service-card');
            const imageBox=node('div','service-image');
            const img=node('img');img.src=p.image;img.alt=p.alt;img.loading='lazy';imageBox.append(img);
            const content=node('div','service-content');content.append(node('h3',null,p.title));
            if(p.promo) {
                const offer=node('p');offer.style.color='var(--lime)';
                offer.append('Gran descuento · Antes ',node('del',null,money(p.promo.old)),' · Ahora ',node('strong',null,money(p.promo.current)),' · Ahorra '+money(p.promo.old-p.promo.current));
                content.append(offer);
            }
            content.append(node('p',null,p.teaser));
            const trigger=node('button','product-open');trigger.type='button';
            trigger.setAttribute('aria-label','Ver detalles de '+p.detailTitle);
            trigger.dataset.title=p.detailTitle;trigger.dataset.description=p.description;
            trigger.dataset.price=p.promo?promoText(p.promo):p.priceText;
            trigger.dataset.orderPrice=p.promo?money(p.promo.current):p.priceText;
            trigger.dataset.image=p.image;
            if(p.promo) {
                trigger.dataset.featured=String(p.promo.featured);
                trigger.dataset.old=String(p.promo.old); trigger.dataset.current=String(p.promo.current);
            }
            content.append(trigger);card.append(imageBox,content);cards.push(card);
        }
        if(!cards.length)cards.push(node('p',null,'Pronto encontrarás nuevas tecnologías.'));
        grid.replaceChildren(...cards);
    }
    function renderPromo(p) {
        const dialog=document.getElementById('shopPromo'), image=dialog.querySelector('img'), paragraphs=dialog.querySelectorAll('p'),old=Number(p.dataset.old),current=Number(p.dataset.current);
        document.getElementById('promoTitle').textContent='¡Gran descuento en '+p.dataset.title+'!';
        image.src=p.dataset.image;image.alt=p.dataset.title;
        paragraphs[0].replaceChildren('Antes ',node('del',null,money(old)),' · Ahora ',node('strong',null,money(current)));
        paragraphs[1].textContent='Ahorras '+money(old-current);
    }
    window.ZirqelonCatalog={load,validate,money,renderStore,renderPromo};
})();
