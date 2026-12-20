/* Lógica pura de la app (sin DOM): menú semanal y lista de la compra. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
  var MOMENTOS = ['Desayuno', 'Media mañana', 'Almuerzo', 'Merienda', 'Cena'];
  var TODOS = 'Todos los días';
  // Recetas que son guarniciones, salsas o "comer fuera": no se eligen solas al azar.
  var NO_RANDOM = { R30: 1, R33: 1, R34: 1, R35: 1, R36: 1 };
  var CHIA_ID = 'R02';

  function normalize(s) {
    return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  }

  /* ---------- Fechas ---------- */
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function dateKey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseKey(k) { var p = k.split('-'); return new Date(+p[0], +p[1] - 1, +p[2], 12, 0, 0); }
  function addDays(d, n) { var r = new Date(d.getTime()); r.setDate(r.getDate() + n); return r; }
  function mondayOf(d) {
    var r = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0, 0);
    var wd = (r.getDay() + 6) % 7; // lunes = 0
    return addDays(r, -wd);
  }

  /* ---------- Índices ---------- */
  function buildIndex(data) {
    var recipes = {}, ing = {}, base = {};
    data.recetas.forEach(function (r) { recipes[r.id] = r; ing[r.id] = []; });
    data.ingredientes.forEach(function (i) { (ing[i.receta_id] = ing[i.receta_id] || []).push(i); });
    data.menuBase.forEach(function (m) {
      var k = m.dia + '|' + m.momento;
      (base[k] = base[k] || []).push(m);
    });
    return { data: data, recipes: recipes, ing: ing, base: base };
  }

  function baseOptions(idx, dia, momento) {
    return idx.base[dia + '|' + momento] || [];
  }

  function compFor(idx, mainId) {
    var found = null;
    idx.data.menuBase.forEach(function (m) {
      if (!found && m.id === mainId && m.comp_id) found = m.comp_id;
    });
    return found;
  }

  function candidates(idx, momento, forRandom) {
    return idx.data.recetas.filter(function (r) {
      if (r.momentos.indexOf(momento) < 0) return false;
      if (forRandom && (NO_RANDOM[r.id] || r.tipo === 'Salsa' || r.tipo === 'Comer fuera')) return false;
      return true;
    });
  }

  /* ---------- Aleatorio con semilla ---------- */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function pick(arr, rnd) { return arr[Math.floor(rnd() * arr.length)]; }

  /* ---------- Menú ---------- */
  function slot(idx, mainId) {
    if (!mainId) return null;
    return { main: mainId, comp: compFor(idx, mainId) };
  }

  function usedIds(menu, momento, exceptDay) {
    var used = {};
    menu.forEach(function (day, d) {
      if (d === exceptDay || !day || !day[momento]) return;
      used[day[momento].main] = 1;
    });
    return used;
  }

  // Elige una receta evitando las que se pasan en "avoid"; si no queda ninguna, permite repetir.
  function pickFrom(list, avoid, rnd) {
    var fresh = list.filter(function (r) { return !avoid[r.id]; });
    var pool = fresh.length ? fresh : list;
    return pool.length ? pick(pool, rnd).id : null;
  }

  function generateWeek(idx, mode, opts) {
    opts = opts || {};
    var rnd = mulberry32(opts.seed || 1);
    var chia = opts.chia !== false;
    var menu = [];

    var desOpts = baseOptions(idx, TODOS, 'Desayuno').map(function (m) { return m.id; });
    var mmOpts = baseOptions(idx, TODOS, 'Media mañana').map(function (m) { return m.id; })
      .filter(function (id) { return !(chia && id === CHIA_ID); });
    var merOpts = baseOptions(idx, TODOS, 'Merienda').map(function (m) { return m.id; })
      .filter(function (id) { return !(chia && id === CHIA_ID); });

    for (var d = 0; d < 7; d++) {
      var day = {};
      var dia = DIAS[d];
      menu.push(day);

      if (mode === 'base') {
        day['Desayuno'] = slot(idx, desOpts[d % desOpts.length]);
        day['Media mañana'] = slot(idx, mmOpts[d % mmOpts.length]);
        day['Merienda'] = slot(idx, chia ? CHIA_ID : merOpts[(d + 2) % merOpts.length]);
        ['Almuerzo', 'Cena'].forEach(function (mo) {
          var o = baseOptions(idx, dia, mo)[0];
          day[mo] = o ? { main: o.id, comp: o.comp_id || null } : null;
        });
      } else {
        var dayAvoid = {};
        // Almuerzo y cena sin repetir plato en la semana (si hay opciones de sobra)
        ['Almuerzo', 'Cena'].forEach(function (mo) {
          var avoid = usedIds(menu, mo, d);
          for (var k in dayAvoid) avoid[k] = 1;
          var id = pickFrom(candidates(idx, mo, true), avoid, rnd);
          day[mo] = slot(idx, id);
          if (id) dayAvoid[id] = 1;
        });
        var dAvoid = usedIds(menu, 'Desayuno', d);
        day['Desayuno'] = slot(idx, pickFrom(candidates(idx, 'Desayuno', true), dAvoid, rnd));
        var snackAvoid = { };
        if (chia) snackAvoid[CHIA_ID] = 1;
        var mmId = pickFrom(candidates(idx, 'Media mañana', true), snackAvoid, rnd);
        day['Media mañana'] = slot(idx, mmId);
        if (chia) {
          day['Merienda'] = slot(idx, CHIA_ID);
        } else {
          var a2 = { }; if (mmId) a2[mmId] = 1;
          day['Merienda'] = slot(idx, pickFrom(candidates(idx, 'Merienda', true), a2, rnd));
        }
      }
    }
    return menu;
  }

  // Cambia una casilla por otra receta al azar (distinta de la actual y de las usadas ese día)
  function rerollSlot(idx, menu, d, momento, seed) {
    var rnd = mulberry32(seed || Date.now());
    var cur = menu[d][momento] ? menu[d][momento].main : null;
    var avoid = {};
    if (cur) avoid[cur] = 1;
    MOMENTOS.forEach(function (mo) {
      if (mo !== momento && menu[d][mo]) avoid[menu[d][mo].main] = 1;
    });
    if (momento === 'Almuerzo' || momento === 'Cena') {
      var wk = usedIds(menu, momento, d);
      for (var k in wk) avoid[k] = 1;
    }
    var id = pickFrom(candidates(idx, momento, true), avoid, rnd);
    return slot(idx, id);
  }

  function plannedRecipes(menu) {
    var out = [];
    menu.forEach(function (day) {
      MOMENTOS.forEach(function (mo) {
        var s = day && day[mo];
        if (!s) return;
        out.push(s.main);
        if (s.comp) out.push(s.comp);
      });
    });
    return out;
  }

  /* ---------- Lista de la compra ---------- */
  var COUNT_UNITS = { ud: 1, lata: 1, rodaja: 1, diente: 1, taza: 1, chorrito: 1, pizca: 1 };

  function roundQty(v, unit) {
    if (v == null) return null;
    if (unit === 'g' || unit === 'ml') return v >= 10 ? Math.ceil(v / 5) * 5 : Math.ceil(v);
    if (COUNT_UNITS[unit]) return Math.ceil(v - 1e-9);
    if (unit === 'cda' || unit === 'cdta') return Math.ceil(v * 2 - 1e-9) / 2;
    return Math.ceil(v * 10 - 1e-9) / 10;
  }

  function fmtNum(n) {
    var s = (Math.round(n * 100) / 100).toString();
    return s.replace('.', ',');
  }

  function formatQty(item) {
    if (item.cantidad == null) return 'al gusto';
    var q = item.cantidad, u = item.unidad;
    if (u === 'g' && q >= 1000) return fmtNum(q / 1000) + ' kg';
    if (u === 'ml' && q >= 1000) return fmtNum(q / 1000) + ' l';
    return fmtNum(q) + ' ' + u;
  }

  function buildShoppingList(idx, menu, opts) {
    opts = opts || {};
    var personas = opts.personas || 1;
    var includeOptional = opts.includeOptional !== false;
    var acc = {};
    var catOrder = idx.data.catalogos.categoriasSuper;

    plannedRecipes(menu).forEach(function (rid) {
      var r = idx.recipes[rid];
      if (!r) return;
      var scale = personas / (r.raciones || 1);
      (idx.ing[rid] || []).forEach(function (i) {
        if (i.opcional && !includeOptional) return;
        var unit = i.cantidad == null ? 'al gusto' : i.unidad;
        var key = normalize(i.ingrediente) + '|' + unit;
        var it = acc[key];
        if (!it) {
          it = acc[key] = {
            key: key, nombre: i.ingrediente, unidad: unit, cantidad: null,
            categoria: i.categoria, opcional: true, recetas: [], notas: []
          };
        }
        if (i.cantidad != null) it.cantidad = (it.cantidad || 0) + i.cantidad * scale;
        if (!i.opcional) it.opcional = false;
        if (it.recetas.indexOf(r.nombre) < 0) it.recetas.push(r.nombre);
        if (i.nota && it.notas.indexOf(i.nota) < 0) it.notas.push(i.nota);
      });
    });

    var list = Object.keys(acc).map(function (k) {
      var it = acc[k];
      it.cantidad = roundQty(it.cantidad, it.unidad);
      return it;
    });
    list.sort(function (a, b) {
      var ca = catOrder.indexOf(a.categoria), cb = catOrder.indexOf(b.categoria);
      if (ca !== cb) return ca - cb;
      return a.nombre.localeCompare(b.nombre, 'es');
    });
    return list;
  }

  /* Estado de un producto: 'nevera' | 'comprar' | 'comprado'.
     La nevera es "pegajosa": si marcas algo en la nevera, sigue así las semanas siguientes. */
  function stateOf(week, fridge, key) {
    var s = week && week.states && week.states[key];
    if (s) return s;
    return fridge && fridge[key] ? 'nevera' : 'comprar';
  }

  function summarize(list, week, fridge) {
    var c = { nevera: 0, comprar: 0, comprado: 0, total: list.length };
    list.forEach(function (it) { c[stateOf(week, fridge, it.key)]++; });
    return c;
  }

  function listAsText(list, week, fridge, onlyPending) {
    var lines = [], cat = null;
    list.forEach(function (it) {
      var st = stateOf(week, fridge, it.key);
      if (onlyPending && st !== 'comprar') return;
      if (it.categoria !== cat) {
        cat = it.categoria;
        if (lines.length) lines.push('');
        lines.push(cat.toUpperCase());
      }
      var mark = st === 'comprado' ? '[x] ' : st === 'nevera' ? '[nevera] ' : '[ ] ';
      lines.push(mark + it.nombre + ' — ' + formatQty(it));
    });
    return lines.join('\n');
  }

  function weekLabel(monday) {
    var meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
    var end = addDays(monday, 6);
    var a = monday.getDate() + (monday.getMonth() !== end.getMonth() ? ' ' + meses[monday.getMonth()] : '');
    return a + ' – ' + end.getDate() + ' ' + meses[end.getMonth()] + ' ' + end.getFullYear();
  }

  return {
    DIAS: DIAS, MOMENTOS: MOMENTOS, CHIA_ID: CHIA_ID,
    normalize: normalize, dateKey: dateKey, parseKey: parseKey, addDays: addDays, mondayOf: mondayOf,
    buildIndex: buildIndex, baseOptions: baseOptions, compFor: compFor, candidates: candidates,
    generateWeek: generateWeek, rerollSlot: rerollSlot, slot: slot, plannedRecipes: plannedRecipes,
    buildShoppingList: buildShoppingList, formatQty: formatQty, stateOf: stateOf,
    summarize: summarize, listAsText: listAsText, weekLabel: weekLabel
  };
});
