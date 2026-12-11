// =====================================================================
//  TURNOS VILLGUZ · guardado en Google Drive
//  Pegar TODO este código en Extensiones → Apps Script de la planilla
//  "Turnos VILLGUZ" (reemplazando lo que haya) y publicarlo como
//  aplicación web (Ejecutar como: yo · Acceso: cualquier usuario).
//  La contraseña se crea la primera vez que se entra a /turnos/.
//  Es independiente de la contraseña del panel de liquidaciones.
// =====================================================================

var HOJA_DATOS = '_datos';   // copia completa (no tocar)
var SISTEMA = 'Turnos';
var TROZO = 40000;

function doGet() {
  return ContentService.createTextOutput('Turnos VILLGUZ: ' + estado() + '. Entrá desde www.villguzrefrigeracion.com/turnos/');
}

function doPost(e) {
  // Adjuntos (facturas, fotos): van directo a Drive, sin trabar el guardado de turnos
  var r0;
  try {
    r0 = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (r0.action === 'subir' || r0.action === 'archivo' || r0.action === 'borrarAdj') return adjuntos(r0);
  } catch (err0) { return salida({ ok: false, error: String(err0) }); }
  // La contraseña se revisa ANTES de esperar turno: así nadie puede trabar el guardado mandando claves falsas
  var req = r0, props = PropertiesService.getScriptProperties(), guardada = props.getProperty('PW');
  if (req.action !== 'setup') {
    if (!guardada) return salida({ ok: false, error: 'sin_clave' });
    if (hash(req.pw || '') !== guardada) { Utilities.sleep(800); return salida({ ok: false, error: 'clave' }); }
  }
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return salida({ ok: false, error: 'ocupado' });
  try {

    if (req.action === 'setup') {
      if (guardada) return salida({ ok: false, error: 'ya_configurado' });
      if (String(req.pw || '').length < 6) return salida({ ok: false, error: 'corta' });
      props.setProperty('PW', hash(req.pw));
      return salida({ ok: true });
    }
    if (req.action === 'load') {
      var d = leer();
      if (req.have && req.have === d.version) return salida({ ok: true, same: true, version: d.version });
      if (req.have && d.data && req.have < d.version) return salida({ ok: true, delta: delta(d.data, req.have), version: d.version });
      return salida({ ok: true, data: d.data, version: d.version });
    }

    // Guardado por registro: cada persona manda solo lo que cambió,
    // así dos empleados pueden trabajar a la vez sin pisarse.
    if (req.action === 'save') {
      var actual = leer();
      var data = actual.data || { cfg: {}, items: [] };
      data.items = data.items || [];
      data.dels = data.dels || [];
      var v = (actual.version || 0) + 1;
      var pos = {};
      data.items.forEach(function (it, i) { pos[it.id] = i; });
      (req.changes || []).forEach(function (it) {
        if (!it || !it.id) return;
        if (pos.hasOwnProperty(it.id)) {
          var viejo = data.items[pos[it.id]];
          if ((Number(viejo.mod) || 0) <= (Number(it.mod) || 0)) { it.v = v; data.items[pos[it.id]] = it; }
        } else { it.v = v; pos[it.id] = data.items.length; data.items.push(it); }
      });
      var borrar = {};
      (req.deletes || []).forEach(function (id) { borrar[id] = true; });
      if (req.deletes && req.deletes.length) {
        data.items = data.items.filter(function (it) { return !borrar[it.id]; });
        req.deletes.forEach(function (id) { data.dels.push([id, v]); });
      }
      if (req.cfg) { data.cfg = req.cfg; data.cfgv = v; }
      escribir(data, v);
      try { tablas(data, false); } catch (err) { console.log(err); }  // la pestaña CLIENTES se actualiza desde el menú (es muy grande)
      // Devuelve solo lo que cambió desde la versión que tenía ese equipo
      return salida({ ok: true, version: v, delta: delta(data, req.have || 0) });
    }

    // Archivo anual: saca de la base los turnos terminados antes de una fecha,
    // los guarda en la pestaña "ARCHIVO <año>" y deja el resumen en la ficha del cliente.
    if (req.action === 'archivar') {
      var hasta = String(req.hasta || '');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(hasta)) return salida({ ok: false, error: 'fecha' });
      var act = leer(), datos = act.data || { cfg: {}, items: [] };
      var va = (act.version || 0) + 1, ahora = Date.now();
      datos.dels = datos.dels || [];
      var porId = {};
      datos.items.forEach(function (it) { porId[it.id] = it; });
      var arch = [], quedan = [];
      datos.items.forEach(function (it) {
        var viejo = (it.kind === 'turno' && it.estado === 'hecho' && it.fecha && it.fecha < hasta) ||
          (it.kind === 'taller' && it.estado === 'entregado' && (it.fecha || it.ingreso || '') < hasta) ||
          (it.kind === 'dia' && it.fecha && it.fecha < hasta);
        (viejo ? arch : quedan).push(it);
      });
      arch.forEach(function (t) {
        if (t.kind !== 'turno' || !t.clienteId || !porId[t.clienteId]) return;
        var c = porId[t.clienteId], h = {
          f: t.fecha, t: t.tecnico || '', o: [t.ordenFab, t.ordenTS].filter(String).join(' / '), tp: t.tipo || '',
          p: [t.producto, t.marca].filter(String).join(' '), fa: [(t.fallas || []).join(', '), t.falla].filter(String).join(' — '), r: t.resultado || '', sol: t.sol || ''
        };
        Object.keys(h).forEach(function (k) { if (!h[k]) delete h[k]; });
        c.hist = (c.hist || []).concat([h]).sort(function (a, b) { return (b.f || '') > (a.f || '') ? 1 : -1; });
        c.v = va; c.mod = ahora;
      });
      arch.forEach(function (it) { datos.dels.push([it.id, va]); });
      datos.items = quedan;
      escribir(datos, va);
      try { guardarArchivo(arch); } catch (err) { console.log(err); }
      try { tablas(datos, false); } catch (err) { console.log(err); }
      return salida({ ok: true, archivados: arch.length, version: va, delta: delta(datos, req.have || 0) });
    }

    if (req.action === 'clave') {
      if (String(req.nueva || '').length < 6) return salida({ ok: false, error: 'corta' });
      props.setProperty('PW', hash(req.nueva));
      return salida({ ok: true });
    }
    return salida({ ok: false, error: 'accion' });
  } catch (err) {
    registrarError((req.action || '') + ': ' + err);
    return salida({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

// =====================================================================
//  ADJUNTOS: facturas de compra, fotos del equipo, capturas.
//  Se guardan en la carpeta de Drive "Turnos VILLGUZ - Adjuntos",
//  con una subcarpeta por cliente / equipo. El turno guarda solo el enlace.
// =====================================================================
var CARPETA_ADJ = 'Turnos VILLGUZ - Adjuntos';
function carpetaRaiz() {
  var props = PropertiesService.getScriptProperties(), id = props.getProperty('ADJ_ROOT');
  if (id) { try { var f0 = DriveApp.getFolderById(id); if (!f0.isTrashed()) return f0; } catch (e) {} }
  var it = DriveApp.getFoldersByName(CARPETA_ADJ), f = it.hasNext() ? it.next() : DriveApp.createFolder(CARPETA_ADJ);
  props.setProperty('ADJ_ROOT', f.getId()); return f;
}
function subcarpeta(nombre) {
  var raiz = carpetaRaiz(), n = String(nombre || 'Sin cliente').replace(/[\\\/:*?"<>|]/g, ' ').trim().slice(0, 90) || 'Sin cliente';
  var it = raiz.getFoldersByName(n); return it.hasNext() ? it.next() : raiz.createFolder(n);
}
// solo se pueden leer o borrar archivos que estén dentro de la carpeta de adjuntos
function esAdjunto(file) {
  var raiz = carpetaRaiz().getId(), ps = file.getParents();
  while (ps.hasNext()) { var p = ps.next(); if (p.getId() === raiz) return true; var pp = p.getParents(); while (pp.hasNext()) if (pp.next().getId() === raiz) return true; }
  return false;
}
function adjuntos(req) {
  var guardada = PropertiesService.getScriptProperties().getProperty('PW');
  if (!guardada) return salida({ ok: false, error: 'sin_clave' });
  if (hash(req.pw || '') !== guardada) { Utilities.sleep(800); return salida({ ok: false, error: 'clave' }); }
  if (req.action === 'subir') {
    var datos = String(req.datos || '');
    if (!datos) return salida({ ok: false, error: 'vacio' });
    if (datos.length > 15 * 1024 * 1024) return salida({ ok: false, error: 'grande' });
    var blob = Utilities.newBlob(Utilities.base64Decode(datos), req.tipo || 'application/octet-stream', String(req.nombre || 'archivo'));
    var f = subcarpeta(req.carpeta).createFile(blob);
    if (req.desc) f.setDescription(String(req.desc).slice(0, 500));
    return salida({ ok: true, id: f.getId(), nombre: f.getName(), tipo: f.getMimeType(), tam: f.getSize() });
  }
  var file;
  try { file = DriveApp.getFileById(String(req.id || '')); } catch (e) { return salida({ ok: false, error: 'no_existe' }); }
  if (!esAdjunto(file)) return salida({ ok: false, error: 'no_permitido' });
  if (req.action === 'archivo') {
    var b = file.getBlob();
    return salida({ ok: true, nombre: file.getName(), tipo: b.getContentType(), datos: Utilities.base64Encode(b.getBytes()) });
  }
  if (req.action === 'borrarAdj') { file.setTrashed(true); return salida({ ok: true }); }
  return salida({ ok: false, error: 'accion' });
}
// Ejecutar UNA vez desde el editor (botón ▶) para darle permiso de guardar archivos en tu Drive.
function autorizarDrive() {
  var f = carpetaRaiz();
  Logger.log('Listo. Los adjuntos se guardan en la carpeta: ' + f.getName() + ' (' + f.getUrl() + ')');
}

function delta(data, desde) {
  return {
    items: (data.items || []).filter(function (it) { return (it.v || 0) > desde; }),
    dels: (data.dels || []).filter(function (x) { return x[1] > desde; }).map(function (x) { return x[0]; }),
    cfg: (data.cfgv || 0) > desde ? data.cfg : null
  };
}

// Menú en la planilla: Turnos VILLGUZ → Actualizar pestaña CLIENTES
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Turnos VILLGUZ').addItem('Actualizar pestaña CLIENTES', 'actualizarClientes').addToUi();
}
function actualizarClientes() {
  var d = leer();
  tablas(d.data, true);
  SpreadsheetApp.getActiveSpreadsheet().toast('Pestaña CLIENTES actualizada');
}

function salida(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function hash(t) {
  var b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'villguz-turnos::' + t, Utilities.Charset.UTF_8);
  return b.map(function (x) { return ('0' + (x & 255).toString(16)).slice(-2); }).join('');
}

// ---------- Pestañas para mirar desde Drive (se rehacen en cada guardado) ----------
var TIPOS = { SG: 'S/G', GT: 'GTIA', GTT: 'GTIA TALLER', AC: 'ACEPTADO' };
var SOL = { ok: 'SOLUCIONADO', volver: 'HAY QUE VOLVER', presu: 'PRESUPUESTADO', acepto: 'ACEPTÓ PRESUPUESTO', repuesto: 'NECESITA REPUESTO', taller: 'PASÓ AL TALLER', ausente: 'NO ESTABA', retirado: 'RETIRO REALIZADO', entregado: 'ENTREGA REALIZADA', externo: 'FLETE EXTERNO DEL CLIENTE' };
var DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
var ENC = ['ESTADO', 'INGRESÓ', 'TIPO', 'ORDEN FÁBRICA', 'ORDEN TS', 'CLIENTE', 'DOMICILIO', 'ZONA', 'TELÉFONO', 'EQUIPO', 'FALLA', 'CONFIRMACIÓN', 'RESULTADO', 'ATENDIÓ'];

function fmt(iso) { if (!iso) return ''; var p = String(iso).split('-'); return p.length < 3 ? iso : p[2] + '/' + p[1] + '/' + p[0].slice(2); }
function tipoTxt(t) { var s = TIPOS[t.tipo] || ''; if (t.tipo === 'SG' && t.visita) s += ' $' + Number(t.visita).toLocaleString('es-AR'); if (t.flete) s += ' · ' + String(t.flete).toUpperCase(); return s; }
function fila(t) {
  var est = t.estado === 'hecho' ? 'HECHO' : t.estado === 'asignado' ? 'TURNO' : t.estado === 'repuesto' ? 'ESPERA REPUESTO' : 'SIN DÍA';
  var conf = t.estado === 'asignado' ? (t.conf === 'confirmada' ? 'CONFIRMÓ' : t.conf === 'enviada' ? 'WHATSAPP ENVIADO' : 'SIN CONFIRMAR') : (SOL[t.sol] || '');
  var falla = [(t.fallas || []).join(', '), t.falla].filter(String).join(' — ');
  return [est, fmt(t.ingreso || t.alta), tipoTxt(t), t.ordenFab || '', t.ordenTS || '', t.nombre || '', [t.domicilio, t.ref].filter(String).join(' · '), t.zona || '', t.telefono || '',
    [t.producto, t.marca, t.modelo].filter(String).join(' '), falla, conf, [t.resultado, t.nota].filter(String).join(' · '), [t.atendio, t.canal].filter(String).join(' · ')];
}

function tablas(d, conClientes) {
  if (!d) return;
  var items = (d.items || []).filter(function (t) { return t.estado !== 'cancelado'; });
  var turnos = items.filter(function (t) { return t.kind === 'turno'; });
  var tecs = (d.cfg && d.cfg.tecnicos) || [];
  var fuera = (d.cfg && d.cfg.zonasFuera) || [];
  var desde = new Date(Date.now() - 120 * 864e5).toISOString().slice(0, 10);  // últimos 4 meses
  var notas = {};
  items.filter(function (t) { return t.kind === 'dia'; }).forEach(function (t) { notas[t.tecnico + '|' + t.fecha] = t.texto; });
  tecs.forEach(function (tec) {
    var mios = turnos.filter(function (t) { return t.tecnico === tec && t.fecha && t.fecha >= desde && t.estado !== 'repuesto'; })
      .sort(function (a, b) { return a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : 0; });
    var filas = [], marcas = [], dia = '';
    mios.forEach(function (t) {
      if (t.fecha !== dia) {
        dia = t.fecha; var dt = new Date(dia + 'T12:00:00');
        if (filas.length) filas.push(blanco());
        marcas.push(filas.length + 2);
        filas.push([DIAS[dt.getDay()] + ' ' + fmt(dia), notas[tec + '|' + dia] || ''].concat(new Array(ENC.length - 2).fill('')));
      }
      filas.push(fila(t));
    });
    poner('TURNOS ' + tec.toUpperCase(), ENC, filas, marcas);
  });
  poner('SIN DÍA', ENC, turnos.filter(function (t) { return t.estado === 'pendiente' && !t.flete && fuera.indexOf(t.zona) < 0; }).map(fila));
  poner('POR CONFIRMAR', ['DÍA', 'TÉCNICO'].concat(ENC), turnos.filter(function (t) { return t.estado === 'asignado' && t.conf !== 'confirmada'; })
    .map(function (t) { return [fmt(t.fecha), t.tecnico || ''].concat(fila(t)); }));
  poner('ESPERAN REPUESTO', ENC, turnos.filter(function (t) { return t.estado === 'repuesto'; }).map(fila));
  poner('FLETES', ['DÍA', 'MONTO'].concat(ENC), turnos.filter(function (t) { return t.flete && t.estado !== 'hecho'; })
    .map(function (t) { return [fmt(t.fecha), Number(t.fleteMonto) || ''].concat(fila(t)); }));
  poner('FUERA DE ZONA', ['DÍA', 'TÉCNICO'].concat(ENC), turnos.filter(function (t) { return fuera.indexOf(t.zona) >= 0 && t.estado !== 'hecho'; })
    .map(function (t) { return [fmt(t.fecha), t.tecnico || ''].concat(fila(t)); }));
  var est = { esperando: 'ESPERANDO', en_reparacion: 'EN REPARACIÓN', repuesto: 'ESPERANDO REPUESTO', listo: 'LISTO', entregado: 'ENTREGADO' };
  poner('TALLER', ['N° ORDEN', 'EQUIPO', 'CLIENTE', 'FALLA', 'TÉCNICO', 'DÍA EN TALLER', 'ESTADO', 'NOTA'], items.filter(function (t) { return t.kind === 'taller'; })
    .map(function (t) { return [t.orden || '', t.equipo || '', t.cliente || '', t.falla || '', t.tecnico || '', fmt(t.fecha), est[t.estado] || t.estado || '', t.nota || '']; }));
  if (conClientes) {
    var visitas = {};
    turnos.forEach(function (t) { if (t.clienteId && t.estado === 'hecho') visitas[t.clienteId] = (visitas[t.clienteId] || 0) + 1; });
    poner('CLIENTES', ['CÓD. TS', 'NOMBRE', 'TELÉFONO', 'OTRO TELÉFONO', 'DOMICILIO', 'REFERENCIA', 'LOCALIDAD', 'ZONA', 'EMAIL', 'VISITAS', 'ÚLTIMA VISITA (planilla vieja)', 'MARCA', 'MOTIVO'],
      items.filter(function (t) { return t.kind === 'cliente'; }).sort(function (a, b) { return String(a.nombre).localeCompare(String(b.nombre)); }).map(function (c) {
        var h = (c.hist || [])[0] || {};
        return [c.codTS || '', c.nombre || '', c.telefono || '', c.tel2 || '', c.domicilio || '', c.ref || '', c.localidad || '', c.zona || '', c.email || '', (c.hist || []).length + (visitas[c.id] || 0),
          h.f ? fmt(h.f) + ' · ' + (h.p || '') + (h.r ? ' — ' + h.r : '') : '', c.flag === 'no' ? 'NO ATENDER' : c.flag === 'complicado' ? 'COMPLICADO' : '', c.motivo || ''];
      }));
  }
  // limpiar pestañas de la versión anterior
  ['PENDIENTES', 'CLIENTES MARCADOS'].forEach(function (n) { var h = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(n); if (h) SpreadsheetApp.getActiveSpreadsheet().deleteSheet(h); });
}

function guardarArchivo(arch) {
  if (!arch.length) return;
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var copia = ss.getSheetByName('_archivo') || (function () { var h = ss.insertSheet('_archivo'); h.hideSheet(); return h; })();
  var porAnio = {};
  arch.forEach(function (it) {
    var f = it.fecha || it.ingreso || '', anio = f.slice(0, 4) || 'sin fecha';
    (porAnio[anio] = porAnio[anio] || []).push(it);
  });
  Object.keys(porAnio).forEach(function (anio) {
    var lista = porAnio[anio].filter(function (it) { return it.kind !== 'dia'; })
      .sort(function (a, b) { return (a.fecha || '') < (b.fecha || '') ? -1 : 1; });
    var enc = ['FECHA', 'TÉCNICO'].concat(ENC);
    var nombre = 'ARCHIVO ' + anio, h = ss.getSheetByName(nombre);
    if (!h) { h = ss.insertSheet(nombre); h.getRange(1, 1, 1, enc.length).setValues([enc]).setFontWeight('bold').setBackground('#56657A').setFontColor('#ffffff'); h.setFrozenRows(1); }
    var filas = lista.map(function (t) {
      if (t.kind === 'taller') return [fmt(t.fecha || t.ingreso), t.tecnico || '', 'TALLER', fmt(t.ingreso), '', '', t.orden || '', t.cliente || '', '', '', t.telefono || '', t.equipo || '', t.falla || '', 'ENTREGADO', t.nota || '', ''];
      return [fmt(t.fecha), t.tecnico || ''].concat(fila(t));
    });
    if (filas.length) h.getRange(h.getLastRow() + 1, 1, filas.length, enc.length).setValues(filas);
  });
  // copia completa (por si hay que recuperar algo)
  var filasJ = arch.map(function (it) { var j = JSON.stringify(it); return [(it.fecha || it.ingreso || '').slice(0, 4), it.id, '~' + j.slice(0, 49000)]; });
  copia.getRange(copia.getLastRow() + 1, 1, filasJ.length, 3).setValues(filasJ);
}

function blanco() { return new Array(ENC.length).fill(''); }

function poner(nombreHoja, encabezado, filas, marcas) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var h = ss.getSheetByName(nombreHoja) || ss.insertSheet(nombreHoja);
  h.clear();
  var todo = [encabezado].concat(filas.map(function (f) { return f.map(function (c) { return typeof c === 'string' && /^[=+\-@]/.test(c) ? "'" + c : c; }); }));
  h.getRange(1, 1, todo.length, encabezado.length).setValues(todo);
  h.getRange(1, 1, 1, encabezado.length).setFontWeight('bold').setBackground('#003370').setFontColor('#ffffff');
  if (marcas && marcas.length) {
    var col = String.fromCharCode(64 + encabezado.length);
    h.getRangeList(marcas.map(function (r) { return 'A' + r + ':' + col + r; })).setFontWeight('bold').setBackground('#EAF5DC');
  }
  h.setFrozenRows(1);
}

// =====================================================================
//  GUARDADO SEGURO, COPIAS AUTOMÁTICAS Y CONTROL
//  - La base se escribe primero en una hoja nueva, se verifica y recién
//    ahí reemplaza a la anterior (que queda como "_datos_prev").
//    Si un guardado se corta a la mitad, la base vieja sigue intacta.
//  - Respaldo diario automático en Drive (carpeta "Respaldos VILLGUZ").
//  - Chequeo cada hora: si algo anda mal, manda un mail.
//  Para activarlo: elegir la función "instalar" arriba y tocar ▶ Ejecutar (una sola vez).
// =====================================================================
var HOJA_NUEVA = '_datos_nuevo', HOJA_PREV = '_datos_prev', HOJA_ERR = '_errores';
var CARPETA_BK = 'Respaldos VILLGUZ', TZ = 'America/Argentina/Tucuman';

function hoja(n) {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), h = ss.getSheetByName(n);
  if (!h) { h = ss.insertSheet(n); h.hideSheet(); }
  return h;
}
function hojaDatos() { return hoja(HOJA_DATOS); }

function leerDe(h) {
  if (!h) return null;
  var n = h.getLastRow();
  if (n < 2) return null;
  var vals = h.getRange(1, 1, n, 1).getValues();
  var version = Number(vals[0][0]) || 0;
  var json = vals.slice(1).map(function (r) { return String(r[0]).replace(/^~/, ''); }).join('');
  return { data: json ? JSON.parse(json) : null, version: version };
}

// Lee la base; si está vacía o rota, usa la copia anterior
function leer() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var h = ss.getSheetByName(HOJA_DATOS), prev = ss.getSheetByName(HOJA_PREV), r = null;
  try { r = leerDe(h); } catch (e) { registrarError('La base principal no se pudo leer: ' + e); }
  if (r) return r;
  if (prev) {
    try { var r2 = leerDe(prev); if (r2) { registrarError('Se usó la copia anterior de la base (_datos_prev).'); return r2; } }
    catch (e2) { registrarError('La copia anterior tampoco se pudo leer: ' + e2); }
  }
  if (h && h.getLastRow() >= 2) throw new Error('La base está dañada. Recuperala desde "Respaldos VILLGUZ" o desde el historial de versiones de la planilla.');
  return { data: null, version: 0 };
}

// Escribe en una hoja nueva, verifica y recién ahí reemplaza
function escribir(data, version) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var json = JSON.stringify(data);
  var filas = [[version]];
  // cada trozo lleva "~" adelante para que Sheets nunca lo tome como fórmula
  for (var i = 0; i < json.length; i += TROZO) filas.push(['~' + json.substr(i, TROZO)]);
  var nueva = ss.getSheetByName(HOJA_NUEVA);
  if (nueva) nueva.clear(); else { nueva = ss.insertSheet(HOJA_NUEVA); nueva.hideSheet(); }
  nueva.getRange(1, 1, filas.length, 1).setValues(filas);
  SpreadsheetApp.flush();
  var chk = leerDe(nueva);
  if (!chk || chk.version !== version || JSON.stringify(chk.data).length !== json.length)
    throw new Error('El guardado no quedó completo; la base anterior no se tocó.');
  var vieja = ss.getSheetByName(HOJA_PREV);
  if (vieja) ss.deleteSheet(vieja);
  var act = ss.getSheetByName(HOJA_DATOS);
  if (act) act.setName(HOJA_PREV);
  nueva.setName(HOJA_DATOS);
}

function registrarError(msg) {
  try {
    var h = hoja(HOJA_ERR);
    h.appendRow([new Date(), String(msg).slice(0, 900)]);
    if (h.getLastRow() > 600) h.deleteRows(1, h.getLastRow() - 500);
  } catch (e) { console.log(e); }
}

function carpetaRespaldos() {
  var props = PropertiesService.getScriptProperties(), id = props.getProperty('BK_ROOT'), raiz = null;
  if (id) { try { raiz = DriveApp.getFolderById(id); if (raiz.isTrashed()) raiz = null; } catch (e) { raiz = null; } }
  if (!raiz) { var it = DriveApp.getFoldersByName(CARPETA_BK); raiz = it.hasNext() ? it.next() : DriveApp.createFolder(CARPETA_BK); props.setProperty('BK_ROOT', raiz.getId()); }
  var sub = raiz.getFoldersByName(SISTEMA);
  return sub.hasNext() ? sub.next() : raiz.createFolder(SISTEMA);
}

// Respaldo diario: copia de la base (.json, se puede cargar desde Ajustes → Cargar copia)
// y los lunes una copia completa de la planilla. Guarda 35 días + el del día 1 de cada mes por un año.
function respaldoDiario() {
  var dest = carpetaRespaldos(), hoy = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  var d = leer();
  if (!d.data) throw new Error('No hay datos para respaldar');
  var nombre = SISTEMA.toLowerCase() + '-' + hoy + '.json', ya = dest.getFilesByName(nombre);
  while (ya.hasNext()) ya.next().setTrashed(true);
  dest.createFile(nombre, JSON.stringify(d.data), 'application/json');
  if (new Date().getDay() === 1) {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    DriveApp.getFileById(ss.getId()).makeCopy(SISTEMA + ' planilla ' + hoy, dest);
  }
  var limite = new Date(Date.now() - 35 * 864e5), anio = new Date(Date.now() - 400 * 864e5), fs = dest.getFiles();
  while (fs.hasNext()) {
    var f = fs.next(), m = f.getName().match(/(\d{4})-(\d{2})-(\d{2})/);
    if (!m) continue;
    var fd = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    if (fd < anio || (fd < limite && m[3] !== '01')) f.setTrashed(true);
  }
  PropertiesService.getScriptProperties().setProperty('ULT_RESPALDO', hoy);
  return nombre;
}

// Chequeo cada hora: base legible, respaldo al día, espacio en Drive y errores nuevos. Si hay algo, manda mail.
function chequeo() {
  var props = PropertiesService.getScriptProperties(), prob = [];
  try { var d = leer(); if (!d.data) prob.push('La base está vacía.'); }
  catch (e) { prob.push('No se puede leer la base: ' + e); }
  var ult = props.getProperty('ULT_RESPALDO');
  if (!ult) prob.push('Todavía no se hizo ningún respaldo automático.');
  else if ((Date.now() - new Date(ult + 'T12:00:00').getTime()) / 864e5 > 2) prob.push('El último respaldo automático es del ' + ult + '.');
  try {
    var usado = DriveApp.getStorageUsed(), lim = DriveApp.getStorageLimit();
    if (lim > 0 && usado / lim > 0.85) prob.push('El espacio de Google Drive está al ' + Math.round(100 * usado / lim) + '%.');
  } catch (e) {}
  var h = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(HOJA_ERR), desde = Number(props.getProperty('ULT_AVISO_ERR') || 0), nuevos = [];
  if (h && h.getLastRow()) {
    h.getRange(1, 1, h.getLastRow(), 2).getValues().forEach(function (r) { var t = new Date(r[0]).getTime(); if (t > desde) nuevos.push(Utilities.formatDate(new Date(r[0]), TZ, 'dd/MM HH:mm') + ' · ' + r[1]); });
  }
  if (nuevos.length) prob.push('Errores nuevos (' + nuevos.length + '):\n  - ' + nuevos.slice(-15).join('\n  - '));
  if (!prob.length) return 'OK';
  var clave = prob.join('|').replace(/Errores nuevos[\s\S]*/, 'E' + nuevos.length), antes = props.getProperty('ULT_AVISO') || '', cuando = Number(props.getProperty('ULT_AVISO_T') || 0);
  if (clave === antes && Date.now() - cuando < 6 * 3600e3) return 'Ya avisado';
  var para = props.getProperty('AVISO_MAIL') || Session.getEffectiveUser().getEmail();
  MailApp.sendEmail(para, 'VILLGUZ ' + SISTEMA + ': hay que revisar algo',
    'El chequeo automático de ' + SISTEMA + ' encontró esto:\n\n- ' + prob.join('\n- ') +
    '\n\nLos respaldos están en Google Drive, carpeta "' + CARPETA_BK + '/' + SISTEMA + '".\nEste aviso se repite como máximo cada 6 horas si el problema sigue.');
  props.setProperty('ULT_AVISO', clave); props.setProperty('ULT_AVISO_T', String(Date.now())); props.setProperty('ULT_AVISO_ERR', String(Date.now()));
  return 'Avisado';
}

// Ejecutar UNA vez desde el editor (▶): programa el respaldo diario (3 AM) y el chequeo cada hora, y hace un primer respaldo.
function instalar() {
  ScriptApp.getProjectTriggers().forEach(function (t) { var f = t.getHandlerFunction(); if (f === 'respaldoDiario' || f === 'chequeo') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('respaldoDiario').timeBased().atHour(3).everyDays(1).inTimezone(TZ).create();
  ScriptApp.newTrigger('chequeo').timeBased().everyHours(1).create();
  var n = respaldoDiario();
  Logger.log('Listo. Primer respaldo: ' + n + ' en la carpeta "' + CARPETA_BK + '/' + SISTEMA + '". Respaldo todos los días a las 3 AM y chequeo cada hora (avisos a ' + (PropertiesService.getScriptProperties().getProperty('AVISO_MAIL') || Session.getEffectiveUser().getEmail()) + ').');
}

// Para saber desde afuera si el sistema anda (sin mostrar datos)
function estado() {
  try { var d = leer(); return 'OK · ' + SISTEMA + ' · versión ' + d.version + ' · último respaldo ' + (PropertiesService.getScriptProperties().getProperty('ULT_RESPALDO') || 'ninguno'); }
  catch (e) { return 'ERROR · ' + SISTEMA + ' · ' + e; }
}
