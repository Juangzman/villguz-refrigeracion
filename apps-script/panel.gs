// =====================================================================
//  PANEL VILLGUZ · guardado en Google Drive
//  Pegar TODO este código en Extensiones → Apps Script de la planilla
//  "Panel VILLGUZ - Liquidaciones" (reemplazando lo que haya).
//  No hace falta cambiar nada: la contraseña se crea la primera vez
//  que se entra al panel desde la web.
// =====================================================================

var HOJA_DATOS = '_datos';      // copia completa del panel (no tocar)
var TROZO = 40000;              // tamaño de cada celda de datos
var SISTEMA = 'Panel';

function doGet() {
  return ContentService.createTextOutput('Panel VILLGUZ: ' + estado() + '. Entrá desde www.villguzrefrigeracion.com/panel/');
}

function doPost(e) {
  var req;
  try { req = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err0) { return salida({ ok: false, error: 'pedido' }); }
  // La contraseña se revisa ANTES de esperar turno: así nadie puede trabar el guardado mandando claves falsas
  var props = PropertiesService.getScriptProperties(), guardada = props.getProperty('PW');
  if (req.action !== 'setup') {
    if (!guardada) return salida({ ok: false, error: 'sin_clave' });
    if (hash(req.pw || '') !== guardada) { Utilities.sleep(800); return salida({ ok: false, error: 'clave' }); }
  }
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return salida({ ok: false, error: 'ocupado' });
  try {

    // Primera vez: crear la contraseña del equipo
    if (req.action === 'setup') {
      if (guardada) return salida({ ok: false, error: 'ya_configurado' });
      if (String(req.pw || '').length < 6) return salida({ ok: false, error: 'corta' });
      props.setProperty('PW', hash(req.pw));
      return salida({ ok: true });
    }
    if (req.action === 'load') {
      var d = leer();
      return salida({ ok: true, data: d.data, version: d.version });
    }
    if (req.action === 'save') {
      var actual = leer();
      if (actual.version && req.base !== actual.version) {
        return salida({ ok: false, error: 'conflicto', data: actual.data, version: actual.version });
      }
      var v = (actual.version || 0) + 1;
      escribir(req.data, v);
      try { tablas(req.data); } catch (err) { console.log(err); }
      return salida({ ok: true, version: v });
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

function salida(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function hash(t) {
  var b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'villguz::' + t, Utilities.Charset.UTF_8);
  return b.map(function (x) { return ('0' + (x & 255).toString(16)).slice(-2); }).join('');
}

// Pestañas legibles para mirar desde Drive (se rehacen en cada guardado)
function tablas(d) {
  if (!d) return;
  var nombre = {};
  (d.personal || []).forEach(function (p) { nombre[p.id] = p.nombre; });
  var tipos = { sin: 'Sin garantía', visita: 'Sin garantía · solo visita', con: 'Con garantía', taller: 'Garantía de taller' };
  var pago = function (t) {
    if (t.tipo === 'visita') return 0;
    if (t.modo === 'fijo') return Number(t.fijo) || 0;
    return Math.round((Number(t.mo) || 0) * (Number(t.pct) || 0)) / 100;
  };
  poner('Trabajos', ['Orden', 'Ingreso', 'Entrega', 'Cliente', 'Equipo', 'Tipo', 'Técnico', 'Total cobrado', 'Repuestos', 'Mano de obra', 'Concepto', 'A pagar', 'Visita cobrada por técnico', 'Revisada', 'Estado', 'Nota'],
    (d.trabajos || []).map(function (t) {
      return [t.orden, t.fecha, t.entrega || '', t.cliente || '', t.desc || '', tipos[t.tipo] || t.tipo, nombre[t.tecnicoId] || '',
        Number(t.total) || 0, Number(t.repuesto) || 0, Number(t.mo) || 0,
        t.modo === 'fijo' ? (t.tarifa || 'Monto fijo') : ((Number(t.pct) || 0) + ' % M.O.'), pago(t),
        t.tipo === 'visita' ? (Number(t.visita) || 0) : '', t.ok === false ? 'No' : 'Sí', t.liqId ? 'Pagado' : 'Pendiente', t.obs || ''];
    }));
  poner('Fletes', ['Fecha', 'Orden', 'Cliente', 'Zona', 'Recorrido', 'Monto', 'Dueño camioneta', 'Ayudantes'],
    (d.fletes || []).map(function (f) {
      return [f.fecha, f.orden || '', f.cliente || '', f.zona || '', f.modo === 'ida' ? 'Solo ida/vuelta' : 'Ida y vuelta', Number(f.monto) || 0,
        nombre[f.fleteroId] || '', (f.ayudantes || []).map(function (a) { return nombre[a] || ''; }).join(', ')];
    }));
  poner('Liquidaciones', ['N°', 'Fecha de pago', 'Prestador', 'Desde', 'Hasta', 'Total pagado', 'Visitas cobradas por el técnico'],
    (d.liquidaciones || []).map(function (l) { return [l.numero, l.fecha, nombre[l.personaId] || '', l.desde || '', l.hasta || '', Number(l.total) || 0, Number(l.visitas) || 0]; }));
  poner('Personal', ['Nombre', 'DNI/CUIT', 'Rol', '% sin garantía', '% con garantía', 'Fijo semanal', 'Activo'],
    (d.personal || []).map(function (p) { return [p.nombre, p.doc || '', p.rol, Number(p.pctSin) || 0, Number(p.pctCon) || 0, Number(p.semanal) || 0, p.activo === false ? 'No' : 'Sí']; }));
  var dias = ['lun', 'mar', 'mie', 'jue', 'vie'];
  poner('Asistencia', ['Semana (sábado)', 'Ayudante', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Extras y descuentos', 'Estado'],
    (d.asistencias || []).map(function (a) {
      return [a.semana, nombre[a.personaId] || ''].concat(dias.map(function (k) { return a.dias && a.dias[k] ? 'Presente' : 'Falta'; }))
        .concat([(a.ajustes || []).reduce(function (s, x) { return s + (Number(x.monto) || 0); }, 0), a.liqId ? 'Pagado' : 'Pendiente']);
    }));
}

function poner(nombreHoja, encabezado, filas) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var h = ss.getSheetByName(nombreHoja) || ss.insertSheet(nombreHoja);
  h.clear();
  var todo = [encabezado].concat(filas.map(function (f) { return f.map(function (c) { return typeof c === 'string' && /^[=+\-@]/.test(c) ? "'" + c : c; }); }));
  h.getRange(1, 1, todo.length, encabezado.length).setValues(todo);
  h.getRange(1, 1, 1, encabezado.length).setFontWeight('bold').setBackground('#003370').setFontColor('#ffffff');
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
