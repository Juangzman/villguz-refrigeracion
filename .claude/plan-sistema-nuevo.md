# Plan · Sistema propio VILLGUZ (web + app Android + PC)

> **Se mudó:** la versión al día de este plan está en el repositorio privado `Juangzman/villguz-sistema`, en `docs/plan.md`.

Borrador del 11/12/2026, armado con Juan. Se trabaja **en paralelo**: el sistema actual
(web, `turnos/`, `panel/`) y el sistema TS siguen funcionando igual hasta que cada parte
nueva esté probada.

## Objetivo

Un solo sistema con cinco partes conectadas, que se ve igual y actualizado en:
- **Web en la PC** (lo principal para las administrativas).
- **App de Android** (Play Store, privada para la empresa).
- **Programa instalable en la PC** (la misma web instalada como app desde Chrome/Edge).

Partes:
1. **Turnos** (mejora del gestor actual).
2. **Técnicos**: sus turnos y órdenes (calle y taller), estados (en camino, revisando,
   visto, terminado, espera repuesto), informe con fotos, manuales y códigos de error.
3. **Liquidación semanal** (mejora del panel actual, alimentada por lo que cierran los técnicos).
4. **Todo conectado y en tiempo real**, con funcionamiento sin señal en la calle.
5. **Ingreso a taller** (inspirado en TS): cliente, equipo, falla, presupuesto, pagos,
   repuestos, entrega e historial. Meta: reemplazar a TS cuando esté probado.

## Decisiones de base (propuesta)

- **Una sola aplicación web** para todo. De ella salen la app de Android (empaquetada con
  Capacitor, que permite cámara y avisos) y la versión instalable para PC.
- **Base de datos nueva: Firebase (de Google).** Hoy cada sistema guarda todos sus datos
  como una sola copia en una planilla: anda para pocas personas, pero no para técnicos,
  taller, fotos e historial de 10 años con varias personas editando a la vez.
  Firebase da: datos en tiempo real entre PC y celular, funcionamiento sin conexión,
  usuarios con permisos, guardado de fotos/manuales y avisos al celular.
  Alternativa a evaluar: Supabase (más cómodo para reportes y la migración de TS, más
  trabajo para el modo sin conexión).
- **Proyecto aparte**: repositorio nuevo y privado (ej. `villguz-sistema`) y subdominio
  propio (ej. `app.villguzrefrigeracion.com`). No se toca `main` de este repo.
- Datos de ejemplo para desarrollar. Los datos reales se importan recién al pasar cada parte.
- Manuales de fábrica: van en almacenamiento privado, solo para usuarios logueados.
  **Las claves de los portales de fábrica no se pasan por el chat ni se guardan en el código.**

## Etapas

| # | Etapa | Qué incluye | Semanas aprox. |
|---|---|---|---|
| 0 | Cimientos | Respuestas pendientes, cuentas (Firebase, Play Console, D-U-N-S), repo nuevo, diseño base (colores, botones grandes, celular primero), ingreso con usuario y permisos | 2–3 |
| 1 | Turnos v2 | Lo que hace Turnos hoy + semáforo de plazos y resumen diario. Importar datos actuales. Uso en paralelo y después reemplazo | 4–6 |
| 2 | App técnicos | Mis turnos del día, estados, informe con fotos, sin señal, manuales y errores por marca/modelo. Primera versión Android en prueba interna | 4–6 |
| 3 | Liquidación v2 | Semana sábado–viernes armada sola desde lo que cierran los técnicos, revisión, impresión para firmar | 3–4 |
| 4 | Taller (reemplazo de TS) | Ingreso con comprobante y N° de orden, equipo, fotos, presupuesto y aprobación, repuestos, pagos, entrega, historial. Importar clientes de TS. Uso en paralelo con TS 1–3 meses | 8–12 |
| 5 | Publicación | Android en Play Store (privada), versión PC instalable, manual de uso para el equipo | 2–3 (+ revisión de Google) |

Total estimado: **6 a 9 meses** hasta reemplazar TS. Turnos y técnicos pueden estar en uso
en unos **3 meses**.

## Respuestas de Juan (11/12/2026)

- **Usuarios:** Juan es el único que ve todo (maestro). Melina tiene acceso a Liquidación
  (la hace cuando Juan no puede o por orden de él). Inés y Griselda: administrativas.
- **Técnicos:** celulares Android básicos pero actualizados, y también tablets.
  **Obligatorio: todo tiene que adaptarse bien a cualquier tamaño de pantalla**
  (celular chico, tablet vertical y horizontal, PC).
- **Facturación (ARCA):** no se factura desde el sistema por ahora, pero el diseño deja lugar
  para agregarla más adelante.
- **TS:** los clientes ya se exportaron a Turnos. El historial y los presupuestos no se pueden
  exportar. Juan va a dar acceso a su PC para recorrer TS pestaña por pestaña y copiar su
  funcionamiento (no sus datos): hacerlo en una sesión aparte, con un cliente de prueba abierto,
  y sin guardar capturas con datos de clientes.
- **Base de datos:** Juan averigua Firebase. Prefiere pagar todo en Google.
- **Proyecto nuevo:** sí, siempre que no afecte en nada al sistema actual.

## Preguntas abiertas

1. Firebase: confirmación de Juan.

## Decisión: cuenta de Google Play (11/12/2026)

- **Cuenta personal** de Play Console, sin D-U-N-S (el nombre legal en ARCA no coincide con
  el nombre de fantasía VILLGUZ). Uso interno, 10 a 15 personas.
- La app se reparte por el canal de **prueba interna** (hasta 100 personas). No hace falta
  publicarla abierta ni la prueba de 12 personas por 14 días.
- Si la empresa crece: cuenta de organización con D-U-N-S y se transfiere la app a esa cuenta.

## Sistema actual mientras tanto

- Las mejoras al sistema actual se publican fuera del horario de trabajo.
- Pendientes propuestas para el actual: semáforo de plazos y resumen diario, ruta del día
  por técnico por WhatsApp (pueden pasar directo a Turnos v2).
