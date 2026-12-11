// =====================================================================
//  PEGAR AL FINAL DE "Código.gs" (no reemplaza nada de lo que ya tenés)
//  Recibe los turnos que se piden desde www.villguzrefrigeracion.com
//  y los guarda con la misma función guardarTurnoEnSheet de siempre.
// =====================================================================
function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000); // evita que dos turnos simultáneos se pisen en la planilla

    var d = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    var limpiar = function (v, max) {
      var s = String(v == null ? "" : v).trim().substring(0, max || 150);
      return /^[=+\-@]/.test(s) ? "'" + s : s; // evita que un texto se tome como fórmula
    };
    var tiposValidos = ["Sin garantia", "Garantia", "Garantia de taller"];

    var datos = {
      fecha: Utilities.formatDate(new Date(), "America/Argentina/Buenos_Aires", "yyyy-MM-dd"),
      numero_orden: "A generar",
      tipo_servicio: tiposValidos.indexOf(d.tipo_servicio) >= 0 ? d.tipo_servicio : "Sin garantia",
      numero_fabrica: limpiar(d.numero_fabrica, 60),
      nombre: limpiar(d.nombre, 80),
      domicilio: limpiar(d.domicilio, 150),
      telefono: limpiar(d.telefono, 30),
      producto: limpiar(d.producto, 60),
      marca: limpiar(d.marca, 60),
      tecnico: "Pendiente",
      dia_semana: "A confirmar",
      prioridad: "Normal",
      disponibilidad: limpiar(d.disponibilidad, 150)
    };

    if (!datos.nombre || !datos.telefono) {
      return respuesta({ ok: false, error: "Faltan nombre o teléfono" });
    }

    guardarTurnoEnSheet(datos);
    return respuesta({ ok: true });
  } catch (err) {
    return respuesta({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function respuesta(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
