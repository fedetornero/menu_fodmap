/* Interfaz de la app: menú semanal, lista de la compra, recetas y alimentos. */
(function () {
  'use strict';

  const L = window.Logic;
  const data = window.FODMAP_DATA;
  const idx = L.buildIndex(data);
  const KEY = 'fodmap-menu.v1';
  const DEFAULTS = { personas: 1, includeOptional: true, chia: true };

  /* ---------- Estado guardado en el navegador ---------- */
  function loadStore() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && s.weeks) {
        s.settings = Object.assign({}, DEFAULTS, s.settings);
        s.fridge = s.fridge || {};
        return s;
      }
    } catch (e) { /* sin datos previos */ }
    return { settings: Object.assign({}, DEFAULTS), weeks: {}, fridge: {} };
  }
  const store = loadStore();

  function save() {
    try {
      const keys = Object.keys(store.weeks).sort();
      while (keys.length > 30) delete store.weeks[keys.shift()];
      localStorage.setItem(KEY, JSON.stringify(store));
    } catch (e) { /* almacenamiento no disponible: la app sigue funcionando sin guardar */ }
  }

  const view = {
    tab: 'portada',
    weekKey: L.dateKey(L.mondayOf(new Date())),
    shopFilter: 'todos',
    recipeQ: '', recipeMomento: '',
    foodQ: '', foodEstado: ''
  };

  function getWeek() {
    let w = store.weeks[view.weekKey];
    if (!w) {
      w = store.weeks[view.weekKey] = {
        menu: L.generateWeek(idx, 'base', { chia: store.settings.chia }),
        states: {}
      };
      save();
    }
    return w;
  }

  /* ---------- Utilidades DOM ---------- */
  function add(el, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) c.forEach(function (x) { add(el, x); });
    else el.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c)));
  }
  function h(tag, attrs) {
    const el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        const v = attrs[k];
        if (v == null || v === false) return;
        if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = v;
        else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2).toLowerCase(), v);
        else el.setAttribute(k, v === true ? '' : v);
      });
    }
    for (let i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function btn(label, onclick, cls, extra) {
    return h('button', Object.assign({ type: 'button', class: cls || 'btn', onclick: onclick }, extra || {}), label);
  }
  const root = document.getElementById('app');

  /* ---------- Modales ---------- */
  let modalEl = null;
  function closeModal() {
    if (modalEl) { modalEl.remove(); modalEl = null; document.body.classList.remove('no-scroll'); }
  }
  function openModal(title, content, focusEl) {
    closeModal();
    const dialog = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      h('div', { class: 'modal-head' },
        h('h2', { text: title }),
        btn('Cerrar', closeModal, 'btn small', { 'aria-label': 'Cerrar' })),
      h('div', { class: 'modal-body' }, content));
    modalEl = h('div', { class: 'backdrop', onclick: function (e) { if (e.target === modalEl) closeModal(); } }, dialog);
    document.body.appendChild(modalEl);
    document.body.classList.add('no-scroll');
    if (focusEl) focusEl.focus();
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeModal(); });

  /* ---------- Piezas reutilizables ---------- */
  function recipeMeta(r) {
    return h('div', { class: 'meta' },
      r.tiempo ? h('span', { class: 'chip', text: '≈ ' + r.tiempo + ' min' }) : null,
      r.semillas ? h('span', { class: 'chip seeds', text: 'Semillas' }) : null);
  }

  function ingredientLine(i) {
    const q = L.formatQty({ cantidad: i.cantidad, unidad: i.unidad });
    return h('li', null,
      h('span', { class: 'ing-q', text: q }), ' ',
      h('span', { text: i.ingrediente }),
      i.opcional ? h('span', { class: 'chip opt', text: 'opcional' }) : null,
      i.nota ? h('span', { class: 'ing-note', text: ' · ' + i.nota }) : null);
  }

  function openRecipe(id) {
    const r = idx.recipes[id];
    if (!r) return;
    const ings = idx.ing[id] || [];
    const body = h('div', { class: 'recipe' },
      h('img', { class: 'photo', src: r.imagen, alt: r.nombre, width: '480', height: '320' }),
      h('p', { class: 'muted small', text: r.imagen_origen }),
      h('div', { class: 'meta' },
        r.momentos.map(function (m) { return h('span', { class: 'chip', text: m }); }),
        h('span', { class: 'chip', text: r.tipo }),
        r.tiempo ? h('span', { class: 'chip', text: '≈ ' + r.tiempo + ' min' }) : null,
        r.semillas ? h('span', { class: 'chip seeds', text: 'Semillas' }) : null),
      ings.length
        ? [h('h3', { text: 'Ingredientes (para ' + r.raciones + (r.raciones === 1 ? ' ración' : ' raciones') + ')' }),
           h('ul', { class: 'ing-list' }, ings.map(ingredientLine))]
        : h('p', { class: 'muted', text: 'Esta opción no lleva lista de ingredientes.' }),
      h('h3', { text: 'Preparación' }),
      h('p', { text: r.preparacion }),
      r.fodmap ? [h('h3', { text: 'Notas FODMAP' }), h('p', { text: r.fodmap })] : null,
      h('p', { class: 'muted small', text: 'Fuente: ' + r.fuente + '. Los tiempos y las cantidades marcadas como estimadas son aproximados.' }));
    openModal(r.nombre, body);
  }

  /* ---------- Menú ---------- */
  function persistAndRender() { save(); render(); }

  function shiftWeek(n) {
    view.weekKey = L.dateKey(L.addDays(L.parseKey(view.weekKey), 7 * n));
    render();
  }

  function regenerate(mode) {
    if (!confirm('Se sustituirá el menú de esta semana. ¿Continuar?')) return;
    const w = getWeek();
    w.menu = L.generateWeek(idx, mode, { chia: store.settings.chia, seed: Date.now() % 2147483647 });
    persistAndRender();
  }

  function openPicker(d, mo, mode) {
    const w = getWeek();
    let showAll = false, q = '';
    const search = h('input', { type: 'search', class: 'input', placeholder: 'Buscar receta…', 'aria-label': 'Buscar receta' });
    const results = h('div', { class: 'pick-list' });
    const day = w.menu[d] || (w.menu[d] = {});

    function apply(id) {
      if (mode === 'comp') {
        if (day[mo]) day[mo].comp = id;
      } else {
        day[mo] = L.slot(idx, id);
      }
      closeModal();
      persistAndRender();
    }

    function renderResults() {
      results.textContent = '';
      let list = mode === 'comp' || showAll ? data.recetas : L.candidates(idx, mo, false);
      const nq = L.normalize(q);
      if (nq) list = list.filter(function (r) { return L.normalize(r.nombre).indexOf(nq) >= 0; });
      list = list.slice().sort(function (a, b) { return a.nombre.localeCompare(b.nombre, 'es'); });
      if (!list.length) results.appendChild(h('p', { class: 'muted', text: 'No hay recetas con ese nombre.' }));
      list.forEach(function (r) {
        const cur = day[mo] && (mode === 'comp' ? day[mo].comp : day[mo].main) === r.id;
        results.appendChild(h('button', {
          type: 'button', class: 'pick' + (cur ? ' current' : ''), onclick: function () { apply(r.id); }
        }, h('span', { class: 'pick-name', text: r.nombre }),
           h('span', { class: 'pick-meta', text: r.tipo + (r.tiempo ? ' · ≈ ' + r.tiempo + ' min' : '') })));
      });
    }
    search.addEventListener('input', function () { q = search.value; renderResults(); });

    const extras = [];
    if (mode === 'main') {
      extras.push(h('label', { class: 'check' },
        h('input', { type: 'checkbox', onchange: function (e) { showAll = e.target.checked; renderResults(); } }),
        ' Mostrar todas las recetas, no solo las de ' + mo.toLowerCase()));
    }
    const clear = (mode === 'main' && day[mo]) || (mode === 'comp' && day[mo] && day[mo].comp)
      ? btn(mode === 'main' ? 'Quitar plato' : 'Sin acompañamiento', function () {
          if (mode === 'main') day[mo] = null; else day[mo].comp = null;
          closeModal(); persistAndRender();
        }, 'btn danger small')
      : null;
    renderResults();
    openModal((mode === 'comp' ? 'Acompañamiento: ' : 'Cambiar ') + mo.toLowerCase() + ' del ' + L.DIAS[d].toLowerCase(),
      h('div', null, search, extras, clear, results), search);
  }

  function slotRow(d, mo, s) {
    const w = getWeek();
    const body = h('div', { class: 'slot-body' });
    let thumb = null;
    if (s) {
      const r = idx.recipes[s.main];
      thumb = h('button', { type: 'button', class: 'thumb-btn', 'aria-label': 'Ver receta: ' + r.nombre, onclick: function () { openRecipe(r.id); } },
        h('img', { class: 'thumb', src: r.imagen, alt: '', loading: 'lazy', width: '96', height: '64' }));
      body.appendChild(h('button', { type: 'button', class: 'dish', onclick: function () { openRecipe(r.id); } }, r.nombre));
      body.appendChild(recipeMeta(r));
      if (s.comp && idx.recipes[s.comp]) {
        const c = idx.recipes[s.comp];
        body.appendChild(h('div', { class: 'comp' }, '+ ',
          h('button', { type: 'button', class: 'linklike', onclick: function () { openPicker(d, mo, 'comp'); } }, c.nombre), ' ',
          h('button', { type: 'button', class: 'x', 'aria-label': 'Quitar acompañamiento', onclick: function () {
            s.comp = null; persistAndRender();
          } }, '×')));
      } else if (mo === 'Almuerzo' || mo === 'Cena') {
        body.appendChild(h('button', { type: 'button', class: 'linklike small', onclick: function () { openPicker(d, mo, 'comp'); } }, '+ Añadir acompañamiento'));
      }
    } else {
      body.appendChild(h('span', { class: 'empty', text: 'Sin plato' }));
    }
    const actions = h('div', { class: 'slot-actions' },
      btn('Cambiar', function () { openPicker(d, mo, 'main'); }, 'btn small', { 'aria-label': 'Cambiar ' + mo + ' del ' + L.DIAS[d] }),
      btn('Al azar', function () {
        w.menu[d][mo] = L.rerollSlot(idx, w.menu, d, mo, Date.now() % 2147483647);
        persistAndRender();
      }, 'btn small', { 'aria-label': 'Otra opción al azar para ' + mo + ' del ' + L.DIAS[d] }));
    return h('div', { class: 'slot' }, h('div', { class: 'slot-label', text: mo }), h('div', { class: 'slot-main' }, thumb, body), actions);
  }

  function renderMenu() {
    const w = getWeek();
    const monday = L.parseKey(view.weekKey);
    const thisWeek = view.weekKey === L.dateKey(L.mondayOf(new Date()));
    const todayIdx = (new Date().getDay() + 6) % 7;

    const nav = h('div', { class: 'weeknav' },
      btn('‹', function () { shiftWeek(-1); }, 'btn icon', { 'aria-label': 'Semana anterior' }),
      h('div', { class: 'weeklabel' }, L.weekLabel(monday), thisWeek ? h('span', { class: 'chip now', text: 'Esta semana' }) : null),
      btn('›', function () { shiftWeek(1); }, 'btn icon', { 'aria-label': 'Semana siguiente' }),
      thisWeek ? null : btn('Hoy', function () { view.weekKey = L.dateKey(L.mondayOf(new Date())); render(); }, 'btn small'));

    const chia = h('label', { class: 'check' },
      h('input', Object.assign({ type: 'checkbox', onchange: function (e) { store.settings.chia = e.target.checked; save(); } },
        store.settings.chia ? { checked: true } : {})),
      ' Pudin de chía cada día (recomendado para el estreñimiento)');

    const tools = h('div', { class: 'toolbar' },
      btn('Menú del documento', function () { regenerate('base'); }, 'btn primary'),
      btn('Menú variado', function () { regenerate('variado'); }, 'btn'),
      chia);

    const days = L.DIAS.map(function (dia, d) {
      const date = L.addDays(monday, d);
      const dayData = w.menu[d] || {};
      return h('section', { class: 'day' + (thisWeek && d === todayIdx ? ' today' : '') },
        h('h2', null, dia + ' ', h('span', { class: 'daynum', text: String(date.getDate()) })),
        L.MOMENTOS.map(function (mo) { return slotRow(d, mo, dayData[mo]); }));
    });

    return h('div', { class: 'view' }, nav, tools, h('div', { class: 'days' }, days),
      h('p', { class: 'muted small', text: 'Toca el nombre de un plato para ver ingredientes y preparación. Los cambios se guardan en este navegador.' }));
  }

  /* ---------- Compra ---------- */
  function setState(key, state) {
    const w = getWeek();
    w.states[key] = state;
    if (state === 'nevera') store.fridge[key] = true; else delete store.fridge[key];
    save();
  }

  function renderShop() {
    const w = getWeek();
    const s = store.settings;
    const list = L.buildShoppingList(idx, w.menu, { personas: s.personas, includeOptional: s.includeOptional });

    const summary = h('div', { class: 'summary', 'aria-live': 'polite' });
    const chips = h('div', { class: 'filters', role: 'group', 'aria-label': 'Filtrar lista' });
    const listEl = h('div', { class: 'shop-list' });

    const FILTERS = [['todos', 'Todos'], ['comprar', 'Por comprar'], ['nevera', 'En la nevera'], ['comprado', 'Comprado']];

    function refresh() {
      const c = L.summarize(list, w, store.fridge);
      summary.textContent = '';
      const done = c.nevera + c.comprado;
      summary.appendChild(h('div', { class: 'summary-text' },
        h('strong', { text: c.comprar + ' por comprar' }),
        ' · ' + c.nevera + ' en la nevera · ' + c.comprado + ' comprados · ' + c.total + ' en total'));
      summary.appendChild(h('div', { class: 'progress', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(c.total), 'aria-valuenow': String(done) },
        h('div', { class: 'bar', style: 'width:' + (c.total ? Math.round(done * 100 / c.total) : 0) + '%' })));

      chips.textContent = '';
      FILTERS.forEach(function (f) {
        const n = f[0] === 'todos' ? c.total : c[f[0]];
        chips.appendChild(h('button', {
          type: 'button', class: 'chipbtn' + (view.shopFilter === f[0] ? ' on' : ''), 'aria-pressed': view.shopFilter === f[0] ? 'true' : 'false',
          onclick: function () { view.shopFilter = f[0]; refresh(); }
        }, f[1] + ' (' + n + ')'));
      });

      listEl.textContent = '';
      let cat = null, group = null, shown = 0;
      list.forEach(function (it) {
        const st = L.stateOf(w, store.fridge, it.key);
        if (view.shopFilter !== 'todos' && st !== view.shopFilter) return;
        if (it.categoria !== cat) {
          cat = it.categoria;
          group = h('ul', { class: 'items' });
          listEl.appendChild(h('section', { class: 'cat' }, h('h3', { text: cat }), group));
        }
        shown++;
        const g = h('div', { class: 'seg', role: 'group', 'aria-label': 'Estado de ' + it.nombre });
        [['nevera', 'Nevera'], ['comprar', 'Comprar'], ['comprado', 'Comprado']].forEach(function (p) {
          g.appendChild(h('button', {
            type: 'button', class: 'seg-btn seg-' + p[0] + (st === p[0] ? ' on' : ''), 'aria-pressed': st === p[0] ? 'true' : 'false',
            onclick: function () { setState(it.key, p[0]); refresh(); updateBadge(); }
          }, p[1]));
        });
        group.appendChild(h('li', { class: 'item st-' + st },
          h('div', { class: 'item-main' },
            h('div', { class: 'item-name' }, it.nombre, it.opcional ? h('span', { class: 'chip opt', text: 'opcional' }) : null),
            h('div', { class: 'item-qty', text: L.formatQty(it) }),
            h('div', { class: 'item-for muted small', text: 'Para: ' + it.recetas.join(', ') })),
          g));
      });
      if (!shown) {
        listEl.appendChild(h('p', { class: 'muted', text: list.length ? 'No hay productos en este filtro.' : 'El menú de esta semana está vacío: añade platos en la pestaña Menú.' }));
      }
    }

    const personas = h('select', { class: 'input', 'aria-label': 'Número de personas', onchange: function (e) {
      s.personas = +e.target.value; save(); render();
    } }, [1, 2, 3, 4, 5, 6].map(function (n) {
      return h('option', Object.assign({ value: String(n) }, n === s.personas ? { selected: true } : {}), n + (n === 1 ? ' persona' : ' personas'));
    }));
    const opt = h('label', { class: 'check' },
      h('input', Object.assign({ type: 'checkbox', onchange: function (e) { s.includeOptional = e.target.checked; save(); render(); } },
        s.includeOptional ? { checked: true } : {})),
      ' Incluir ingredientes opcionales');

    const actions = h('div', { class: 'toolbar' },
      btn('Copiar pendientes', function () {
        const txt = L.listAsText(list, w, store.fridge, true) || 'No queda nada por comprar.';
        const done = function () { flash('Lista copiada'); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, function () { fallbackCopy(txt); });
        else fallbackCopy(txt);
      }, 'btn'),
      btn('Reiniciar estados', function () {
        if (!confirm('Todos los productos de esta semana volverán a "Por comprar" (los de la nevera se mantienen). ¿Continuar?')) return;
        w.states = {}; save(); render();
      }, 'btn'));

    const wrap = h('div', { class: 'view' },
      h('div', { class: 'toolbar' }, h('label', { class: 'field' }, 'Cantidades para ', personas), opt),
      summary, chips, actions, listEl,
      h('p', { class: 'muted small', text: 'Cantidades aproximadas: las que no figuran en el plan de la dietista son estimaciones. Lo que marques "En la nevera" se mantiene en las semanas siguientes hasta que lo cambies.' }));
    refresh();
    return wrap;
  }

  function fallbackCopy(txt) {
    const ta = h('textarea', { class: 'copybox', 'aria-label': 'Lista para copiar' });
    ta.value = txt;
    openModal('Copia la lista', h('div', null, h('p', { class: 'muted', text: 'Selecciona y copia el texto:' }), ta), ta);
    ta.select();
  }

  let flashTimer = null;
  function flash(msg) {
    let el = document.getElementById('toast');
    if (!el) { el = h('div', { id: 'toast', class: 'toast', role: 'status' }); document.body.appendChild(el); }
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(flashTimer);
    flashTimer = setTimeout(function () { el.classList.remove('show'); }, 1800);
  }

  /* ---------- Recetas ---------- */
  function renderRecipes() {
    const listEl = h('div', { class: 'cards' });
    function refresh() {
      listEl.textContent = '';
      const nq = L.normalize(view.recipeQ);
      const items = data.recetas.filter(function (r) {
        if (view.recipeMomento && r.momentos.indexOf(view.recipeMomento) < 0) return false;
        if (!nq) return true;
        const hay = L.normalize(r.nombre + ' ' + r.proteina + ' ' + (idx.ing[r.id] || []).map(function (i) { return i.ingrediente; }).join(' '));
        return hay.indexOf(nq) >= 0;
      });
      if (!items.length) listEl.appendChild(h('p', { class: 'muted', text: 'No hay recetas con ese filtro.' }));
      items.forEach(function (r) {
        listEl.appendChild(h('button', { type: 'button', class: 'card', onclick: function () { openRecipe(r.id); } },
          h('img', { class: 'card-img', src: r.imagen, alt: '', loading: 'lazy', width: '480', height: '320' }),
          h('span', { class: 'card-title', text: r.nombre }),
          h('span', { class: 'card-sub', text: r.momentos.join(' · ') + ' · ' + r.tipo + (r.tiempo ? ' · ≈ ' + r.tiempo + ' min' : '') })));
      });
    }
    const q = h('input', { type: 'search', class: 'input', placeholder: 'Buscar por receta o ingrediente…', 'aria-label': 'Buscar recetas', value: view.recipeQ });
    q.addEventListener('input', function () { view.recipeQ = q.value; refresh(); });
    const sel = h('select', { class: 'input', 'aria-label': 'Filtrar por momento del día', onchange: function (e) { view.recipeMomento = e.target.value; refresh(); } },
      h('option', { value: '' }, 'Todos los momentos'),
      L.MOMENTOS.map(function (m) { return h('option', Object.assign({ value: m }, view.recipeMomento === m ? { selected: true } : {}), m); }));
    const wrap = h('div', { class: 'view' }, h('div', { class: 'toolbar' }, q, sel), listEl);
    refresh();
    return wrap;
  }

  /* ---------- Alimentos ---------- */
  function renderFoods() {
    const listEl = h('div', { class: 'foods' });
    const chips = h('div', { class: 'filters', role: 'group', 'aria-label': 'Filtrar por estado' });
    const ESTADOS = ['', 'Permitido', 'Permitido con límite', 'Precaución', 'Evitar'];
    const cls = { 'Permitido': 'ok', 'Permitido con límite': 'lim', 'Precaución': 'warn', 'Evitar': 'no' };

    function refresh() {
      chips.textContent = '';
      ESTADOS.forEach(function (e) {
        chips.appendChild(h('button', {
          type: 'button', class: 'chipbtn' + (view.foodEstado === e ? ' on' : ''), 'aria-pressed': view.foodEstado === e ? 'true' : 'false',
          onclick: function () { view.foodEstado = e; refresh(); }
        }, e || 'Todos'));
      });
      listEl.textContent = '';
      const nq = L.normalize(view.foodQ);
      let cat = null, ul = null, n = 0;
      data.alimentos.forEach(function (a) {
        if (view.foodEstado && a.estado !== view.foodEstado) return;
        if (nq && L.normalize(a.alimento + ' ' + a.nota).indexOf(nq) < 0) return;
        if (a.categoria !== cat) {
          cat = a.categoria; ul = h('ul', { class: 'foodlist' });
          listEl.appendChild(h('section', { class: 'cat' }, h('h3', { text: cat }), ul));
        }
        n++;
        ul.appendChild(h('li', { class: 'food' },
          h('span', { class: 'badge ' + cls[a.estado], text: a.estado }),
          h('span', { class: 'food-name', text: a.alimento }),
          a.limite ? h('span', { class: 'chip', text: 'Máx. ' + a.limite }) : null,
          a.nota ? h('span', { class: 'muted small', text: a.nota }) : null));
      });
      if (!n) listEl.appendChild(h('p', { class: 'muted', text: 'No hay alimentos con ese filtro.' }));
    }
    const q = h('input', { type: 'search', class: 'input', placeholder: 'Buscar alimento…', 'aria-label': 'Buscar alimentos', value: view.foodQ });
    q.addEventListener('input', function () { view.foodQ = q.value; refresh(); });
    const wrap = h('div', { class: 'view' }, h('div', { class: 'toolbar' }, q), chips, listEl,
      h('p', { class: 'muted small', text: 'Guía orientativa basada en el plan de la dietista-nutricionista. Ante dudas o síntomas, consulta con ella.' }));
    refresh();
    return wrap;
  }

  /* ---------- Estructura general ---------- */
  function pendingCount() {
    const w = getWeek();
    const list = L.buildShoppingList(idx, w.menu, { personas: store.settings.personas, includeOptional: store.settings.includeOptional });
    return L.summarize(list, w, store.fridge).comprar;
  }

  function updateBadge() {
    const b = document.getElementById('badge');
    if (b) b.textContent = String(pendingCount());
  }

  /* ---------- Ayuda visual: 75 g de verdura ---------- */
  const VERDURAS = [
    ['calabacin', 'Calabacín'], ['tomate', 'Tomate'], ['brocoli', 'Brócoli'],
    ['calabaza', 'Calabaza'], ['col', 'Col'], ['pimiento-rojo', 'Pimiento rojo'],
    ['pimiento-verde', 'Pimiento verde'], ['judias-verdes', 'Judías verdes'], ['pepino', 'Pepino']
  ];
  const verSrc = function (v) { return 'img/verduras/' + v[0] + '.jpg'; };

  let verShow = null;
  function openVerdura(i) {
    const n = VERDURAS.length;
    const img = h('img', { class: 'ver-big', alt: '' });
    const cap = h('p', { class: 'ver-cap' });
    const count = h('p', { class: 'muted ver-count' });
    function show(k) {
      i = (k + n) % n;
      img.src = verSrc(VERDURAS[i]);
      img.alt = VERDURAS[i][1] + ': ración de 75 g';
      cap.textContent = VERDURAS[i][1];
      count.textContent = (i + 1) + ' de ' + n + ' · ración de 75 g';
    }
    const body = h('div', { class: 'ver-viewer' }, img, cap, count,
      h('div', { class: 'ver-nav' },
        h('button', { type: 'button', class: 'btn', onclick: function () { show(i - 1); } }, '‹ Anterior'),
        h('button', { type: 'button', class: 'btn', onclick: function () { show(i + 1); } }, 'Siguiente ›')));
    show(i);
    openModal('Ayuda visual · 75 g de verdura', body);
    verShow = show;
  }

  function renderVerduras() {
    return h('div', { class: 'view' },
      h('h2', null, 'Ayuda visual para 75 g de verdura'),
      h('p', { class: 'muted', text: 'Así se ve una ración de 75 g de cada verdura (no tiene que estar medida a rajatabla). Toca una foto para verla grande y pasar de una a otra.' }),
      h('div', { class: 'ver-grid' }, VERDURAS.map(function (v, i) {
        return h('button', { type: 'button', class: 'ver-card', onclick: function () { openVerdura(i); } },
          h('img', { src: verSrc(v), alt: '', loading: 'lazy', width: '480', height: '384' }),
          h('span', { class: 'ver-name', text: v[1] }));
      })));
  }

  /* ---------- Portada ---------- */
  const PORTADA_IMGS = ['R31', 'R21', 'R33', 'R09', 'R23', 'R32'];
  function renderPortada() {
    return h('section', { class: 'cover' },
      h('div', { class: 'cover-mosaic', 'aria-hidden': 'true' }, PORTADA_IMGS.map(function (id) {
        return h('img', { src: 'img/' + id + '.jpg', alt: '', width: '480', height: '320' });
      })),
      h('div', { class: 'cover-body' },
        h('p', { class: 'cover-kicker', text: 'Tu plan de comidas' }),
        h('h1', { class: 'cover-title' }, 'Menú semanal ', h('span', { class: 'accent', text: 'FODMAP' })),
        h('p', { class: 'cover-sub', text: 'Menú de la semana, lista de la compra, recetas y guía de alimentos en un solo lugar.' }),
        h('button', { type: 'button', class: 'btn primary cover-go', onclick: function () { go('menu'); } }, 'Ver el menú de la semana'),
        h('p', { class: 'cover-hint', text: 'Abre el menú ☰ de arriba a la izquierda para ir a cada módulo.' })));
  }

  /* ---------- Módulos y menú desplegable ---------- */
  const TABS = [
    ['portada', 'Portada', '🏠'], ['menu', 'Menú semanal', '📅'], ['compra', 'Lista de la compra', '🛒'],
    ['recetas', 'Recetas', '🍳'], ['alimentos', 'Alimentos', '🥦'], ['verduras', 'Ayuda visual 75 g de verdura', '📏']
  ];
  let drawerOpen = false;

  function go(tab) {
    view.tab = tab; drawerOpen = false; render(); window.scrollTo(0, 0);
  }
  function setDrawer(open) {
    drawerOpen = open;
    const d = document.getElementById('drawer');
    if (!d) return;
    d.classList.toggle('open', open);
    document.body.classList.toggle('drawer-open', open);
    const b = document.getElementById('menu-btn');
    if (b) b.setAttribute('aria-expanded', String(open));
    d.querySelectorAll('button').forEach(function (x) { x.tabIndex = open ? 0 : -1; });
    if (open) d.querySelector('.tab.on, .tab').focus(); else if (b) b.focus();
  }

  function render() {
    closeModal();
    root.textContent = '';
    drawerOpen = false;
    document.body.classList.remove('drawer-open');
    const cover = view.tab === 'portada';
    const current = TABS.filter(function (t) { return t[0] === view.tab; })[0];

    const menuBtn = h('button', {
      type: 'button', id: 'menu-btn', class: 'menu-btn', 'aria-label': 'Abrir menú de módulos',
      'aria-expanded': 'false', 'aria-controls': 'drawer', onclick: function () { setDrawer(!drawerOpen); }
    }, h('span', { class: 'bars', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')));

    const header = h('header', { class: 'top' + (cover ? ' on-cover' : '') },
      h('div', { class: 'top-in' }, menuBtn,
        cover ? null : h('h1', { text: current ? current[1] : '' })));

    const drawer = h('aside', { id: 'drawer', class: 'drawer', 'aria-label': 'Módulos' },
      h('div', { class: 'drawer-head' },
        h('strong', null, 'Menú semanal ', h('span', { class: 'accent', text: 'FODMAP' })),
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Cerrar menú', onclick: function () { setDrawer(false); } }, '✕')),
      h('nav', { 'aria-label': 'Módulos' }, TABS.map(function (t) {
        return h('button', {
          type: 'button', class: 'tab' + (view.tab === t[0] ? ' on' : ''), tabindex: '-1',
          'aria-current': view.tab === t[0] ? 'page' : null, onclick: function () { go(t[0]); }
        }, h('span', { class: 'tab-ico', 'aria-hidden': 'true', text: t[2] }), t[1],
        t[0] === 'compra' ? h('span', { class: 'badge-count', id: 'badge', text: String(pendingCount()) }) : null);
      })));
    const scrim = h('div', { class: 'scrim', onclick: function () { setDrawer(false); } });

    let content;
    if (view.tab === 'compra') content = renderShop();
    else if (view.tab === 'recetas') content = renderRecipes();
    else if (view.tab === 'alimentos') content = renderFoods();
    else if (view.tab === 'verduras') content = renderVerduras();
    else if (cover) content = renderPortada();
    else content = renderMenu();
    root.appendChild(header);
    root.appendChild(scrim);
    root.appendChild(drawer);
    root.appendChild(cover ? h('main', { class: 'main-cover' }, content) : h('main', { class: 'main' }, content));
  }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && drawerOpen) setDrawer(false);
    const v = modalEl && modalEl.querySelector('.ver-viewer');
    if (v && verShow && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault();
      modalEl.querySelector('.ver-nav .btn:' + (e.key === 'ArrowLeft' ? 'first' : 'last') + '-child').click();
    }
  });

  render();
})();
