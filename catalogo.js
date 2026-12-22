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
        const ids = new Set(), codes = new Set();
        for (const p of catalog.products) {
            if (p?.code === undefined) continue;
            if (typeof p.code !== 'string' || !/^\d{5}$/.test(p.code) || p.code === '00000' || codes.has(p.code)) throw new Error('Código de producto inválido o duplicado.');
            codes.add(p.code);
        }
        let nextCode = Math.max(1, ...Array.from(codes, n => Number(n) + 1));
        if (Number.isSafeInteger(catalog.nextCode) && catalog.nextCode >= nextCode && catalog.nextCode <= 100000) nextCode = catalog.nextCode;
        let featured = 0;
        const products = catalog.products.map(p => {
            if (!p || typeof p !== 'object') throw new Error('Producto inválido.');
            const id = cleanString(p.id,'identificador',80);
            if (!/^[a-z0-9-]+$/.test(id) || ids.has(id)) throw new Error('Identificador duplicado o inválido.');
            ids.add(id);
            if (p.code === undefined && nextCode > 99999) throw new Error('No quedan códigos de producto disponibles.');
            const code = p.code ?? String(nextCode++).padStart(5, '0');
            if (typeof p.active !== 'boolean') throw new Error('Visibilidad inválida.');
            let promo = null;
            if (p.promo !== null && p.promo !== undefined) {
                const {old,current,featured:show} = p.promo;
                if (![old,current].every(n => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 100000000) || old <= current || typeof show !== 'boolean') throw new Error('El precio anterior debe ser mayor al precio de oferta.');
                promo = {old,current,featured:show};
                if (p.promo.label !== undefined) promo.label = cleanString(p.promo.label,'nombre de promoción',80);
                if (show && p.active) featured++;
            }
            return {id,code,title:cleanString(p.title,'nombre',120),detailTitle:cleanString(p.detailTitle,'título de detalle',120),
                teaser:cleanString(p.teaser,'resumen',400),description:cleanString(p.description,'descripción',2000),
                priceText:cleanString(p.priceText,'precio',120),image:safeImage(p.image),alt:cleanString(p.alt,'texto alternativo',120),
                active:p.active,promo};
        });
        if (featured > 1) throw new Error('Solo una promoción puede mostrarse al entrar a la web.');
        return {version:1,nextCode,products};
    }
    async function load() {
        if(!window.ZirqelonDB)throw new Error('No se pudo conectar al catálogo.');
        return validate(await window.ZirqelonDB.loadPublic());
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
            content.append(node('p',null,p.teaser));
            const price=node('p','card-price');
            if(p.promo) {
                price.append(node('del',null,money(p.promo.old)),' · Ahora ',node('strong',null,money(p.promo.current)),' · Ahorra '+money(p.promo.old-p.promo.current));
            } else {
                price.textContent=p.priceText;
            }
            content.append(price);
            const trigger=node('button','product-open');trigger.type='button';
            trigger.setAttribute('aria-label','Ver detalles de '+p.detailTitle);
            trigger.dataset.title=p.detailTitle;trigger.dataset.description=p.description;
            trigger.dataset.price=p.promo?promoText(p.promo):p.priceText;
            trigger.dataset.orderPrice=p.promo?money(p.promo.current):p.priceText;
            trigger.dataset.image=p.image; trigger.dataset.code=p.code;
            if(p.promo) {
                trigger.dataset.featured=String(p.promo.featured); if(p.promo.label)trigger.dataset.promoLabel=p.promo.label;
                trigger.dataset.old=String(p.promo.old); trigger.dataset.current=String(p.promo.current);
            }
            content.append(trigger);card.append(imageBox,content);cards.push(card);
        }
        if(!cards.length)cards.push(node('p',null,'Pronto encontrarás nuevas tecnologías.'));
        grid.replaceChildren(...cards);
    }
    function renderPromo(p) {
        const dialog=document.getElementById('shopPromo'), image=dialog.querySelector('img'), paragraphs=dialog.querySelectorAll('p'),old=Number(p.dataset.old),current=Number(p.dataset.current);
        document.getElementById('promoTitle').textContent=p.dataset.promoLabel ? p.dataset.promoLabel+' · '+p.dataset.title : '¡Gran descuento en '+p.dataset.title+'!';
        image.src=p.dataset.image;image.alt=p.dataset.title;
        paragraphs[0].replaceChildren('Antes ',node('del',null,money(old)),' · Ahora ',node('strong',null,money(current)));
        paragraphs[1].textContent='Ahorras '+money(old-current);
    }
    window.ZirqelonCatalog={load,validate,money,renderStore,renderPromo};
})();
