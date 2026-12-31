// ================================================
// LA CABAÑA — Lógica principal v2.0
// ================================================

let clienteEditandoId = null
let clientesCache     = []
let usuarioActual     = null
let nombreUsuarioActual = ''
let _activandoUsuario = null
let _usrModoCliente = {}
let pedidoActualId    = null

// ════════════════════════════════════════════════
// CARTELES DE AVISO / CONFIRMACIÓN (estilo del sistema)
// Reemplazan a alert() y confirm() nativos del navegador.
// ════════════════════════════════════════════════
const _AVISO_ESTILOS = {
  info:    { bg:'#fef3e2', color:'#d68910', icono:'ti-info-circle' },
  ok:      { bg:'#e6f6ee', color:'#1d9e75', icono:'ti-check' },
  error:   { bg:'#fdecec', color:'#e24b4a', icono:'ti-alert-triangle' }
}

// Detecta el tono del mensaje por su contenido (✅ = ok, ⚠️/error = error, resto = info)
function _avisoTipo(msg) {
  const m = String(msg)
  if (m.includes('✅') || /correctamente|guardado|exitos|enviad|actualizado/i.test(m)) return 'ok'
  if (m.includes('⚠️') || m.includes('❌') || /error|no se pudo|fall|inválid|no podés/i.test(m)) return 'error'
  return 'info'
}

function _avisoLimpiarTexto(msg) {
  return String(msg).replace(/[✅⚠️❌🎉]/g, '').trim()
}

// Reemplazo de alert() — muestra un cartel con un solo botón "Aceptar"
function avisar(mensaje, tipo) {
  return new Promise(resolve => {
    const t = tipo || _avisoTipo(mensaje)
    const est = _AVISO_ESTILOS[t] || _AVISO_ESTILOS.info
    document.getElementById('aviso-icono-wrap').style.background = est.bg
    const ic = document.getElementById('aviso-icono')
    ic.className = 'ti ' + est.icono
    ic.style.color = est.color
    document.getElementById('aviso-mensaje').textContent = _avisoLimpiarTexto(mensaje)
    document.getElementById('aviso-botones').innerHTML =
      '<button id="aviso-ok" style="width:100%;background:#0d8fd1;color:#fff;border:none;border-radius:9px;padding:11px;font-size:14px;font-weight:600;cursor:pointer">Aceptar</button>'
    const modal = document.getElementById('modal-aviso')
    modal.style.display = 'flex'
    document.getElementById('aviso-ok').onclick = () => { modal.style.display = 'none'; resolve(true) }
  })
}

// Reemplazo de confirm() — muestra Cancelar + botón de acción. Devuelve true/false.
function confirmar(mensaje, textoConfirmar) {
  return new Promise(resolve => {
    const est = _AVISO_ESTILOS.error
    document.getElementById('aviso-icono-wrap').style.background = est.bg
    const ic = document.getElementById('aviso-icono')
    ic.className = 'ti ' + est.icono
    ic.style.color = est.color
    document.getElementById('aviso-mensaje').textContent = _avisoLimpiarTexto(mensaje)
    document.getElementById('aviso-botones').innerHTML =
      '<button id="aviso-no" style="flex:1;background:#fff;color:var(--color-text-secondary);border:1px solid var(--color-border-tertiary);border-radius:9px;padding:11px;font-size:14px;cursor:pointer">Cancelar</button>' +
      `<button id="aviso-si" style="flex:1;background:#e24b4a;color:#fff;border:none;border-radius:9px;padding:11px;font-size:14px;font-weight:600;cursor:pointer">${textoConfirmar || 'Confirmar'}</button>`
    const modal = document.getElementById('modal-aviso')
    modal.style.display = 'flex'
    document.getElementById('aviso-no').onclick = () => { modal.style.display = 'none'; resolve(false) }
    document.getElementById('aviso-si').onclick = () => { modal.style.display = 'none'; resolve(true) }
  })
}

// ── AL CARGAR ────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  const { data: { session } } = await db.auth.getSession()
  if (session) mostrarApp(session.user)
  else mostrarLogin()
})

// Cerrar cualquier modal abierto con la tecla Escape
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return
  const modales = [
    ['modal-recibido', cerrarModalRecibido],
    ['modal-cobro', cerrarModalCobro],
    ['modal-editar-cobro', cerrarEditarCobro],
    ['modal-detalle-cob', cerrarDetalleCob],
    ['modal-envio-obs', cerrarModalEnvioObs],
    ['modal-informar-pago', cerrarInformarPago],
    ['modal-reclamo', cerrarModalReclamo],
    ['modal-clientes-usuario', cerrarClientesUsuario]
  ]
  modales.forEach(([id, fn]) => {
    const el = document.getElementById(id)
    if (el && el.style.display && el.style.display !== 'none') {
      try { fn() } catch (err) {}
    }
  })
})

// ── AUTH ─────────────────────────────────────────
async function iniciarSesion() {
  const email    = document.getElementById('login-email').value.trim()
  const password = document.getElementById('login-password').value
  if (!email || !password) { mostrarErrorLogin('Completá email y contraseña'); return }
  const loginOkEl = document.getElementById('login-ok')
  if (loginOkEl) loginOkEl.style.display = 'none'
  const { data, error } = await db.auth.signInWithPassword({ email, password })
  if (error) { mostrarErrorLogin('Email o contraseña incorrectos'); return }

  // Verificar que el usuario esté aprobado (activo)
  const { data: perfil } = await db.from('perfiles').select('rol, activo').eq('id', data.user.id).single()
  if (!perfil || perfil.activo === false) {
    await db.auth.signOut()
    mostrarErrorLogin('Tu cuenta está pendiente de aprobación. La empresa debe activarla.')
    return
  }

  mostrarApp(data.user)
}
function mostrarErrorLogin(m) {
  const el = document.getElementById('login-error')
  el.textContent = m; el.style.display = 'block'
}

// Mostrar/ocultar contraseña
function togglePass(inputId, btn) {
  const inp = document.getElementById(inputId)
  if (!inp) return
  if (inp.type === 'password') {
    inp.type = 'text'
    btn.innerHTML = '<i class="ti ti-eye-off" aria-hidden="true"></i>'
  } else {
    inp.type = 'password'
    btn.innerHTML = '<i class="ti ti-eye" aria-hidden="true"></i>'
  }
}

// Alternar entre login y registro
function mostrarRegistro() {
  document.getElementById('form-login-box').style.display = 'none'
  document.getElementById('form-registro-box').style.display = 'block'
  const loginOkEl = document.getElementById('login-ok')
  if (loginOkEl) loginOkEl.style.display = 'none'
}
function mostrarLoginForm() {
  document.getElementById('form-registro-box').style.display = 'none'
  document.getElementById('form-login-box').style.display = 'block'
}

// Registro de un usuario nuevo (queda pendiente)
// ── SELECTOR GEOGRÁFICO (API Georef del gobierno) ──
let _provinciasCache = null
let _municipiosCache = {}  // por provincia_id
let _provinciaSelId = null

async function _cargarProvincias() {
  if (_provinciasCache) return _provinciasCache
  try {
    const r = await fetch('https://apis.datos.gob.ar/georef/api/provincias?campos=id,nombre&max=30', { cache:'no-store' })
    const j = await r.json()
    _provinciasCache = (j.provincias || []).sort((a,b) => a.nombre.localeCompare(b.nombre))
  } catch (e) { _provinciasCache = [] }
  return _provinciasCache
}

async function buscarProvincia(texto) {
  const lista = document.getElementById('reg-provincia-lista')
  const provincias = await _cargarProvincias()
  const t = (texto || '').toLowerCase().trim()
  const filtradas = t ? provincias.filter(p => p.nombre.toLowerCase().includes(t)) : provincias
  if (filtradas.length === 0) {
    lista.innerHTML = '<div class="geo-vacio">Sin resultados</div>'
  } else {
    lista.innerHTML = filtradas.map(p =>
      `<div class="geo-item" onclick="elegirProvincia('${p.id}','${p.nombre.replace(/'/g,"\\'")}')">${p.nombre}</div>`).join('')
  }
  lista.style.display = 'block'
}

function elegirProvincia(id, nombre) {
  document.getElementById('reg-provincia').value = nombre
  document.getElementById('reg-provincia-id').value = id
  document.getElementById('reg-provincia-lista').style.display = 'none'
  _provinciaSelId = id
  // Habilitar localidad y limpiar la anterior
  const loc = document.getElementById('reg-localidad')
  loc.disabled = false
  loc.value = ''
  loc.placeholder = 'Escribí para buscar...'
}

async function _cargarMunicipios(provId) {
  if (_municipiosCache[provId]) return _municipiosCache[provId]
  try {
    const r = await fetch(`https://apis.datos.gob.ar/georef/api/municipios?provincia=${provId}&campos=id,nombre&max=600`, { cache:'no-store' })
    const j = await r.json()
    _municipiosCache[provId] = (j.municipios || []).sort((a,b) => a.nombre.localeCompare(b.nombre))
  } catch (e) { _municipiosCache[provId] = [] }
  return _municipiosCache[provId]
}

async function buscarMunicipio(texto) {
  if (!_provinciaSelId) return
  const lista = document.getElementById('reg-localidad-lista')
  const munis = await _cargarMunicipios(_provinciaSelId)
  const t = (texto || '').toLowerCase().trim()
  const filtrados = t ? munis.filter(m => m.nombre.toLowerCase().includes(t)) : munis
  if (filtrados.length === 0) {
    lista.innerHTML = '<div class="geo-vacio">Sin resultados</div>'
  } else {
    lista.innerHTML = filtrados.slice(0, 50).map(m =>
      `<div class="geo-item" onclick="elegirMunicipio('${m.nombre.replace(/'/g,"\\'")}')">${m.nombre}</div>`).join('')
  }
  lista.style.display = 'block'
}

function elegirMunicipio(nombre) {
  document.getElementById('reg-localidad').value = nombre
  document.getElementById('reg-localidad-lista').style.display = 'none'
}

// Cerrar las listas geográficas al hacer clic afuera
document.addEventListener('click', (e) => {
  if (!e.target.closest('#reg-provincia') && !e.target.closest('#reg-provincia-lista')) {
    const l = document.getElementById('reg-provincia-lista'); if (l) l.style.display = 'none'
  }
  if (!e.target.closest('#reg-localidad') && !e.target.closest('#reg-localidad-lista')) {
    const l = document.getElementById('reg-localidad-lista'); if (l) l.style.display = 'none'
  }
})

async function registrarUsuario() {
  const nombre    = document.getElementById('reg-nombre').value.trim()
  const cuit      = document.getElementById('reg-cuit').value.trim()
  const iva       = document.getElementById('reg-iva').value
  const email     = document.getElementById('reg-email').value.trim()
  const tel       = document.getElementById('reg-telefono').value.trim()
  const direccion = document.getElementById('reg-direccion').value.trim()
  const provincia = document.getElementById('reg-provincia').value.trim()
  const localidad = document.getElementById('reg-localidad').value.trim()
  const pass   = document.getElementById('reg-password').value
  const pass2  = document.getElementById('reg-password2').value

  const errEl = document.getElementById('registro-error')
  const okEl  = document.getElementById('registro-ok')
  errEl.style.display = 'none'; okEl.style.display = 'none'
  const err = (m) => { errEl.textContent = m; errEl.style.display = 'block' }

  // Todos los campos son obligatorios
  if (!nombre)    { err('Completá la razón social / nombre'); return }
  if (!cuit)      { err('Completá el CUIT'); return }
  if (!iva)       { err('Elegí la condición de IVA'); return }
  if (!email)     { err('Completá el email'); return }
  if (!tel)       { err('Completá el teléfono'); return }
  if (!direccion) { err('Completá la dirección'); return }
  if (!provincia) { err('Elegí la provincia'); return }
  if (!localidad) { err('Elegí la localidad'); return }
  if (!pass)      { err('Completá la contraseña'); return }
  if (pass.length < 6) { err('La contraseña debe tener al menos 6 caracteres'); return }
  if (pass !== pass2) { err('Las contraseñas no coinciden'); return }

  const btn = document.getElementById('btn-registrar')
  if (btn) { btn.disabled = true; btn.textContent = 'Creando...' }

  // Crear usuario en auth. Guardamos TODOS los datos del cliente en el metadata,
  // para precargarlos cuando la empresa apruebe el registro y cree la ficha.
  const { data, error } = await db.auth.signUp({
    email,
    password: pass,
    options: { data: {
      nombre_completo: nombre,
      cuit, condicion_iva: iva, telefono: tel,
      direccion, provincia, localidad
    } }
  })

  if (error) {
    if (btn) { btn.disabled = false; btn.textContent = 'Crear cuenta' }
    if (error.message && (error.message.toLowerCase().includes('already') || error.message.toLowerCase().includes('registered'))) {
      err('Ese email ya está registrado. Probá iniciar sesión o recuperar tu contraseña.')
    } else {
      err('Error al crear la cuenta: ' + error.message)
    }
    return
  }

  // Detección de email ya existente: Supabase devuelve user con identities vacío
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    if (btn) { btn.disabled = false; btn.textContent = 'Crear cuenta' }
    err('Ese email ya está registrado. Probá iniciar sesión o recuperar tu contraseña.')
    return
  }

  // Guardar el perfil como pendiente (activo=false) con TODOS los datos del registro,
  // para que la empresa los vea precargados al aprobar.
  if (data.user) {
    await db.from('perfiles').update({
      nombre_completo: nombre,
      telefono: tel || null,
      reg_cuit: cuit || null,
      reg_condicion_iva: iva || null,
      reg_email: email || null,
      reg_direccion: direccion || null,
      reg_provincia: provincia || null,
      reg_localidad: localidad || null,
      activo: false
    }).eq('id', data.user.id)
  }

  // Cerrar cualquier sesión que haya quedado abierta por el signUp
  await db.auth.signOut()

  if (btn) { btn.disabled = false; btn.textContent = 'Crear cuenta' }
  // Limpiar campos del formulario de registro
  ;['reg-nombre','reg-cuit','reg-email','reg-telefono','reg-direccion','reg-provincia','reg-provincia-id','reg-localidad','reg-password','reg-password2'].forEach(id => {
    const e = document.getElementById(id); if (e) e.value = ''
  })
  const ivaSel = document.getElementById('reg-iva'); if (ivaSel) ivaSel.value = ''
  const locInp = document.getElementById('reg-localidad'); if (locInp) { locInp.disabled = true; locInp.placeholder = 'Primero elegí provincia' }
  _provinciaSelId = null
  okEl.style.display = 'none'

  // Volver a la pantalla de login y mostrar ahí el mensaje de éxito
  mostrarLoginForm()
  const loginOkEl = document.getElementById('login-ok')
  if (loginOkEl) {
    loginOkEl.textContent = '✅ Cuenta creada. La empresa va a revisar tu registro y activar tu acceso. Te avisaremos.'
    loginOkEl.style.display = 'block'
  }
}
async function olvidoPassword() {
  const email = document.getElementById('login-email').value.trim()
  if (!email) { mostrarErrorLogin('Escribí tu email primero'); return }
  await db.auth.resetPasswordForEmail(email)
  avisar('✅ Te mandamos un email para restablecer tu contraseña')
}
async function cerrarSesion() { await db.auth.signOut(); mostrarLogin() }
function mostrarLogin() {
  document.getElementById('pantalla-login').style.display = 'flex'
  document.getElementById('pantalla-app').style.display   = 'none'
  // Asegurar que se muestre el form de login (no el de registro)
  const fl = document.getElementById('form-login-box')
  const fr = document.getElementById('form-registro-box')
  if (fl) fl.style.display = 'block'
  if (fr) fr.style.display = 'none'
}
async function mostrarApp(usuario) {
  usuarioActual = usuario
  document.getElementById('pantalla-login').style.display = 'none'
  document.getElementById('pantalla-app').style.display   = 'block'
  const { data: perfil } = await db.from('perfiles').select('nombre_completo, rol').eq('id', usuario.id).single()
  if (perfil) {
    const etiquetaRol = {
      admin:    'Admin',
      empresa:  'Empresa',
      vendedor: 'Vendedor',
      cliente:  'Cliente'
    }[perfil.rol] || ''
    const nombre = perfil.nombre_completo || ''
    nombreUsuarioActual = nombre
    document.getElementById('nombre-usuario').textContent = etiquetaRol ? `${etiquetaRol}: ${nombre}` : nombre
  }

  // Configurar interfaz según el rol del usuario
  await configurarInterfazPorRol()

  mostrarSeccion('dashboard')
  iniciarSistemaAlertas()
}

// Oculta/muestra secciones según el rol
async function configurarInterfazPorRol() {
  const rol = await cargarRolUsuario()
  const esCliente = rol === 'cliente'
  const esVendedor = rol === 'vendedor'

  document.body.classList.remove('rol-cliente', 'rol-vendedor')

  if (esCliente) {
    // El cliente NO ve: clientes (otros), reportes, configuración, usuarios
    const ocultarParaCliente = ['clientes', 'reportes', 'configuracion', 'usuarios', 'comisiones', 'analisis']
    ocultarParaCliente.forEach(sec => {
      const nav = document.getElementById('nav-' + sec)
      if (nav) nav.style.display = 'none'
    })
    document.querySelectorAll('.mobile-more-item').forEach(item => {
      const txt = item.textContent.toLowerCase()
      if (txt.includes('cliente') || txt.includes('reporte') || txt.includes('usuario') || txt.includes('comisi') || txt.includes('análisis')) {
        item.style.display = 'none'
      }
    })
    document.body.classList.add('rol-cliente')

  } else if (esVendedor) {
    // El vendedor ve clientes y reportes (filtrados), pero NO configuración ni usuarios
    const navConfig = document.getElementById('nav-configuracion')
    if (navConfig) navConfig.style.display = 'none'
    const navUsr = document.getElementById('nav-usuarios')
    if (navUsr) navUsr.style.display = 'none'
    // El vendedor no ve Comisiones (es info de gestión)
    const navCom = document.getElementById('nav-comisiones')
    if (navCom) navCom.style.display = 'none'
    // El vendedor no ve el reporte de Vendedor (es info de todo el equipo)
    const repTabVend = document.getElementById('rep-tab-vendedor')
    if (repTabVend) repTabVend.style.display = 'none'
    document.querySelectorAll('.mobile-more-item').forEach(item => {
      const t = item.textContent.toLowerCase()
      if (t.includes('configuraci') || t.includes('usuario')) {
        item.style.display = 'none'
      }
    })
    document.body.classList.add('rol-vendedor')
  }
}

// ── NAVEGACIÓN ───────────────────────────────────
function mostrarSeccion(nombre) {
  document.querySelectorAll('.seccion').forEach(s => s.style.display = 'none')
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('activo'))
  document.getElementById('seccion-' + nombre).style.display = 'block'
  document.getElementById('nav-' + nombre).classList.add('activo')
  if (nombre === 'dashboard') cargarDashboard()
  if (nombre === 'pedidos')   { mostrarVistaPedidos('lista'); cargarPedidos() }
  if (nombre === 'cobranza')  cargarCobranza()
  if (nombre === 'logistica') cargarLogistica()
  if (nombre === 'problemas') cargarProblemas()
  if (nombre === 'clientes')  cargarClientes()
  if (nombre === 'productos') cargarProductos()
  if (nombre === 'comisiones') cargarComisionesInit()
  if (nombre === 'reportes')  cargarReportes()
  if (nombre === 'analisis')  cargarAnalisisInit()
  if (nombre === 'usuarios')  cargarUsuarios()
}

// ── DASHBOARD ────────────────────────────────────
async function cargarDashboard() {
  const rol     = await cargarRolUsuario()
  const esAdmin = rol === 'admin' || rol === 'empresa'

  // El cliente tiene su propio inicio
  if (rol === 'cliente') {
    return cargarInicioCliente()
  }

  const hoy       = new Date()
  const hoyStr    = hoy.toISOString().split('T')[0]
  const inicioMes = new Date(hoy.getFullYear(), hoy.getMonth(), 1).toISOString()
  const inicioMesAnt = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1).toISOString()
  const finMesAnt    = new Date(hoy.getFullYear(), hoy.getMonth(), 0, 23, 59, 59).toISOString()
  const en7dias   = new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0]
  const inicioAnio = new Date(hoy.getFullYear(), 0, 1).toISOString()  // 1 de enero
  const anioActual = hoy.getFullYear()

  // ── Queries en paralelo ─────────────────────────
  let qPedidosMes    = db.from('pedidos').select('id, total, etapa, estado_cobro, monto_cobrado, vendedor_id, created_at').gte('created_at', inicioMes).neq('estado', 'cancelado')
  let qPedidosMesReal = db.from('pedidos').select('id, total, etapa, fecha_pedido').gte('fecha_pedido', inicioMes.split('T')[0]).neq('estado', 'cancelado')
  let qPedidosMesAnt = db.from('pedidos').select('id, total, vendedor_id').gte('created_at', inicioMesAnt).lte('created_at', finMesAnt).neq('estado', 'cancelado')
  let qCobrosMes     = db.from('cobros').select('monto, medio_pago, vendedor_id').gte('created_at', inicioMes)
  // Anuales: por fecha real del pedido (fecha_pedido), para que los retroactivos cuenten en su mes real
  let qPedidosAnio   = db.from('pedidos').select('id, total, vendedor_id').gte('fecha_pedido', inicioAnio.split('T')[0]).neq('estado', 'cancelado')
  let qCobrosAnio    = db.from('cobros').select('monto, vendedor_id').gte('created_at', inicioAnio)
  let qTodosActivos  = db.from('pedidos').select('id, total, etapa').neq('estado', 'cancelado').not('etapa', 'eq', 'cobrado')
  let qDeudaTotal    = db.from('pedidos').select('id, total, monto_cobrado, clientes(razon_social)').or('estado_cobro.is.null,estado_cobro.eq.pendiente,estado_cobro.eq.parcial').in('etapa', ['facturado', 'enviado', 'recibido', 'cobrado'])
  let qVencidos      = db.from('pedidos').select('id, numero, total, monto_cobrado, fecha_vencimiento_cobro, clientes(razon_social)').or('estado_cobro.is.null,estado_cobro.eq.pendiente,estado_cobro.eq.parcial').in('etapa', ['facturado', 'enviado', 'recibido', 'cobrado']).lt('fecha_vencimiento_cobro', hoyStr)
  let qPorVencer     = db.from('pedidos').select('id, numero, total, monto_cobrado, fecha_vencimiento_cobro, clientes(razon_social)').or('estado_cobro.is.null,estado_cobro.eq.pendiente,estado_cobro.eq.parcial').in('etapa', ['facturado', 'enviado', 'recibido', 'cobrado']).gte('fecha_vencimiento_cobro', hoyStr).lte('fecha_vencimiento_cobro', en7dias)
  let qAtascados     = db.from('pedidos').select('id, numero, clientes(razon_social), created_at').eq('etapa', 'facturado').lte('created_at', new Date(Date.now() - 3 * 86400000).toISOString())
  let qAlertas       = db.from('notificaciones_admin').select('id, tipo').eq('leida', false)
  let qVendedores    = esAdmin ? db.from('perfiles').select('id, nombre_completo').neq('rol', 'cliente') : null

  if (!esAdmin) {
    qPedidosMes    = qPedidosMes.eq('vendedor_id', usuarioActual.id)
    qPedidosMesReal = qPedidosMesReal.eq('vendedor_id', usuarioActual.id)
    qPedidosMesAnt = qPedidosMesAnt.eq('vendedor_id', usuarioActual.id)
    qCobrosMes     = qCobrosMes.eq('vendedor_id', usuarioActual.id)
    qPedidosAnio   = qPedidosAnio.eq('vendedor_id', usuarioActual.id)
    qCobrosAnio    = qCobrosAnio.eq('vendedor_id', usuarioActual.id)
    qTodosActivos  = qTodosActivos.eq('vendedor_id', usuarioActual.id)
    qDeudaTotal    = qDeudaTotal.eq('vendedor_id', usuarioActual.id)
    qVencidos      = qVencidos.eq('vendedor_id', usuarioActual.id)
    qPorVencer     = qPorVencer.eq('vendedor_id', usuarioActual.id)
    qAtascados     = qAtascados.eq('vendedor_id', usuarioActual.id)
  }

  const [
    { data: pedidosMes },
    { data: pedidosMesReal },
    { data: pedidosMesAnt },
    { data: cobrosMes },
    { data: pedidosAnio },
    { data: cobrosAnio },
    { data: todosActivos },
    { data: deudaTotal },
    { data: vencidos },
    { data: porVencer },
    { data: atascados },
    { data: alertasPend },
    vendedoresRes
  ] = await Promise.all([
    qPedidosMes, qPedidosMesReal, qPedidosMesAnt, qCobrosMes, qPedidosAnio, qCobrosAnio, qTodosActivos,
    qDeudaTotal, qVencidos, qPorVencer, qAtascados, qAlertas,
    qVendedores ? qVendedores : Promise.resolve({ data: [] })
  ])

  // ── Métricas ────────────────────────────────────
  const facturadoMes    = pedidosMes?.reduce((s, p) => s + Number(p.total), 0) || 0
  const facturadoMesAnt = pedidosMesAnt?.reduce((s, p) => s + Number(p.total), 0) || 0
  const cobradoMes      = cobrosMes?.reduce((s, c) => s + Number(c.monto), 0) || 0
  const pedidosMesCount = pedidosMes?.length || 0
  const cobrosMesCount  = cobrosMes?.length || 0

  const deudaAcum = (deudaTotal || []).reduce((s, p) => s + (Number(p.total) - Number(p.monto_cobrado || 0)), 0)
  const clientesDeudores = new Set((deudaTotal || []).map(p => p.clientes?.razon_social).filter(Boolean)).size

  const ticketProm    = pedidosMesCount > 0 ? Math.round(facturadoMes / pedidosMesCount) : 0
  const ticketPromAnt = pedidosMesAnt?.length > 0 ? Math.round(facturadoMesAnt / pedidosMesAnt.length) : 0

  // ── Acumulados del año ──────────────────────────
  const facturadoAnio   = (pedidosAnio || []).reduce((s, p) => s + Number(p.total), 0)
  const cobradoAnio     = (cobrosAnio || []).reduce((s, c) => s + Number(c.monto), 0)
  const pedidosAnioCount = (pedidosAnio || []).length
  const ticketPromAnio  = pedidosAnioCount > 0 ? Math.round(facturadoAnio / pedidosAnioCount) : 0
  const ticketDelta   = ticketPromAnt > 0 ? Math.round(((ticketProm - ticketPromAnt) / ticketPromAnt) * 100) : null

  // ── Pipeline — acumulativo del mes ──────────────
  // Cada pedido pasa por: pedido → facturado → enviado → recibido → cobrado.
  // Un pedido en una etapa avanzada YA pasó por las anteriores, así que se cuenta en todas.
  const ordenEtapas = ['pedido', 'facturado', 'enviado', 'recibido', 'cobrado']
  const nivelEtapa = (e) => {
    const i = ordenEtapas.indexOf(e)
    return i === -1 ? 0 : i
  }
  const pedidosPipeline = pedidosMesReal || []
  const pipelineAll = {}
  ordenEtapas.forEach((etapa, idx) => {
    // Cuenta los pedidos cuyo nivel es >= al de esta etapa (ya pasaron por acá)
    const alcanzaron = pedidosPipeline.filter(p => nivelEtapa(p.etapa) >= idx)
    pipelineAll[etapa] = {
      count: alcanzaron.length,
      monto: alcanzaron.reduce((s, p) => s + Number(p.total), 0)
    }
  })

  // ── Medios de pago ──────────────────────────────
  const medios = {}
  for (const c of (cobrosMes || [])) {
    medios[c.medio_pago] = (medios[c.medio_pago] || 0) + Number(c.monto)
  }
  const maxMedio = Math.max(...Object.values(medios), 1)
  const mediosIconos = { efectivo:'<i class="ti ti-cash" aria-hidden="true"></i>', transferencia:'<i class="ti ti-building-bank" aria-hidden="true"></i>', cheque:'<i class="ti ti-receipt" aria-hidden="true"></i>', echeq:'<i class="ti ti-device-mobile" aria-hidden="true"></i>' }

  // ── Ranking vendedores ──────────────────────────
  let rankingHTML = ''
  if (esAdmin && vendedoresRes.data?.length > 0) {
    const ranking = vendedoresRes.data.map(v => {
      const peds = (pedidosMes || []).filter(p => p.vendedor_id === v.id)
      const cobs = (cobrosMes || []).filter(c => c.vendedor_id === v.id)
      const fac  = peds.reduce((s,p) => s+Number(p.total), 0)
      const cob  = cobs.reduce((s,c) => s+Number(c.monto), 0)
      const pct  = fac > 0 ? Math.round((cob/fac)*100) : 0
      return { nombre: v.nombre_completo, pedidos: peds.length, facturado: fac, cobrado: cob, pct }
    }).filter(v => v.pedidos > 0).sort((a,b) => b.facturado - a.facturado)

    if (ranking.length > 0) {
      rankingHTML = `
        <div style="background:var(--color-background-primary);border:0.5px solid var(--color-border-tertiary);border-radius:12px;padding:16px;margin-bottom:20px">
          <div style="font-size:11px;font-weight:500;color:var(--color-text-secondary);text-transform:uppercase;letter-spacing:.04em;margin-bottom:14px;display:flex;align-items:center;gap:6px"><i class="ti ti-users" aria-hidden="true"></i> Rendimiento por vendedor — este mes</div>
          <div class="rend-vend-lista">
            ${ranking.map((v, i) => `
              <div class="rend-vend-item">
                <div class="rend-vend-nombre">
                  <span class="rend-vend-rank">${i+1}</span>
                  <span>${v.nombre}</span>
                </div>
                <div class="rend-vend-datos">
                  <div class="rend-vend-dato"><span class="rvd-label">Pedidos</span><span class="rvd-valor">${v.pedidos}</span></div>
                  <div class="rend-vend-dato"><span class="rvd-label">Facturado</span><span class="rvd-valor">${fmtM(v.facturado)}</span></div>
                  <div class="rend-vend-dato"><span class="rvd-label">Cobrado</span><span class="rvd-valor" style="color:${v.pct >= 50 ? '#085041' : '#633806'}">${fmtM(v.cobrado)}</span></div>
                </div>
              </div>`).join('')}
          </div>
        </div>`
    }
  }

  // ── Alertas ─────────────────────────────────────
  // Contar solo problemas de recepción (no pedidos nuevos ni pagos)
  const soloProblemas = (alertasPend || []).filter(a =>
    !a.tipo || a.tipo === 'problema_recepcion'
  )
  const alertasHTML = renderDashAlertas(vencidos, porVencer, atascados, soloProblemas)

  // ── Medios HTML ─────────────────────────────────
  const mediosHTML = Object.keys(medios).length > 0
    ? Object.entries(medios).sort((a,b) => b[1]-a[1]).map(([m, v]) => `
        <div style="padding:8px 0;border-bottom:0.5px solid var(--color-border-tertiary)">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px">
            <span style="font-size:13px">${mediosIconos[m]||'•'} ${labelMedio(m)}</span>
            <span style="font-size:13px;font-weight:500">${fmtM(v)}</span>
          </div>
          <div style="height:4px;background:var(--color-border-tertiary);border-radius:2px">
            <div style="height:4px;background:#378add;border-radius:2px;width:${Math.round((v/maxMedio)*100)}%"></div>
          </div>
        </div>`).join('')
    : '<p style="font-size:13px;color:var(--color-text-tertiary)">Sin cobros este mes</p>'

  // ── Pipeline HTML ────────────────────────────────
  const etapasDef = [
    { id:'pedido',    label:'Pedidos',   color:'#0d8fd1', icono:'ti-package' },
    { id:'facturado', label:'Facturados', color:'#378add', icono:'ti-file-invoice' },
    { id:'enviado',   label:'Enviados',   color:'#1d9e75', icono:'ti-truck' },
    { id:'recibido',  label:'Recibidos',  color:'#ba7517', icono:'ti-hand-stop' },
    { id:'cobrado',   label:'Cobrados',   color:'#1d9e75', icono:'ti-circle-check' },
  ]
  const pipelineHTML = etapasDef.map((e, idx) => `
    <div style="flex:1;text-align:center;padding:16px 8px${idx < 4 ? ';border-right:0.5px solid var(--color-border-tertiary)' : ''}">
      <i class="ti ${e.icono}" style="font-size:20px;color:${pipelineAll[e.id].count > 0 ? e.color : 'var(--color-border-tertiary)'};display:block;margin-bottom:6px" aria-hidden="true"></i>
      <div style="font-size:24px;font-weight:500;color:${pipelineAll[e.id].count > 0 ? e.color : 'var(--color-text-tertiary)'}">
        ${pipelineAll[e.id].count}
      </div>
      <div style="font-size:11px;color:var(--color-text-tertiary);margin-top:3px">${e.label}</div>
      ${pipelineAll[e.id].monto > 0 ? `<div style="font-size:11px;color:var(--color-text-secondary);margin-top:5px">${fmtM(pipelineAll[e.id].monto)}</div>` : ''}
    </div>`).join('')

  // ── Ticket delta HTML ────────────────────────────
  const ticketSubHTML = ticketDelta !== null
    ? `<span style="color:${ticketDelta >= 0 ? '#1d9e75' : '#e24b4a'};font-size:12px">
        ${ticketDelta >= 0 ? '↑' : '↓'} ${Math.abs(ticketDelta)}% vs mes ant.
      </span>`
    : 'sin datos anteriores'

  const nombreMes = hoy.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' })

  // ── Objetivos del mes (vendedor: sus clientes / admin-empresa: todos) ──
  const objetivosLista = await calcularObjetivosDashboard(rol)
  const objetivosHTML  = renderObjetivosDashboard(objetivosLista, rol)

  // ── Qué hacer hoy (acciones) ─────────────────────
  let qSinRendir = db.from('cobros').select('monto').eq('confirmado_empresa', false)
  if (!esAdmin) qSinRendir = qSinRendir.eq('vendedor_id', usuarioActual.id)
  const { data: sinRendirData } = await qSinRendir
  const sinRendirMonto  = (sinRendirData || []).reduce((s, c) => s + Number(c.monto || 0), 0)
  const sinRendirCount  = (sinRendirData || []).length
  const vencidoMonto    = (vencidos || []).reduce((s, p) => s + (Number(p.total) - Number(p.monto_cobrado || 0)), 0)
  const porVencerMonto  = (porVencer || []).reduce((s, p) => s + (Number(p.total) - Number(p.monto_cobrado || 0)), 0)

  const _accion = (cond, color, icon, titulo, valor, sub, onclick) => cond ? `
    <div onclick="${onclick}" style="background:#fff;border:1px solid var(--color-border-tertiary);border-left:4px solid ${color};border-radius:12px;padding:14px;cursor:pointer;display:flex;flex-direction:column;gap:2px">
      <div style="display:flex;align-items:center;gap:7px;color:${color};font-weight:600;font-size:13px"><i class="ti ${icon}" aria-hidden="true"></i> ${titulo}</div>
      <div style="font-size:20px;font-weight:700;line-height:1.1">${valor}</div>
      <div style="font-size:12px;color:var(--color-text-tertiary)">${sub}</div>
    </div>` : ''

  const _accionesArr = [
    _accion((vencidos || []).length > 0, '#e24b4a', 'ti-alert-triangle', 'Vencidos — cobrar ya', fmtM(vencidoMonto), `${(vencidos || []).length} pedido${(vencidos || []).length !== 1 ? 's' : ''}`, "irACobranza('vencido')"),
    _accion((porVencer || []).length > 0, '#d68910', 'ti-clock', 'Vencen esta semana', fmtM(porVencerMonto), `${(porVencer || []).length} pedido${(porVencer || []).length !== 1 ? 's' : ''}`, "irACobranza('pendiente')"),
    _accion(sinRendirCount > 0, '#0d8fd1', 'ti-cash', 'Cobrado sin rendir', fmtM(sinRendirMonto), `${sinRendirCount} pago${sinRendirCount !== 1 ? 's' : ''} para rendir`, "irAPagosPorRendir()"),
    _accion((atascados || []).length > 0, '#7a5bd6', 'ti-player-pause', 'Pedidos trabados', `${(atascados || []).length}`, 'facturados hace +3 días', "mostrarSeccion('pedidos')")
  ].filter(Boolean)

  const quehacerHTML = `
    <div style="font-size:11px;font-weight:700;color:var(--color-marca-oscuro);text-transform:uppercase;letter-spacing:.05em;margin:4px 0 10px;display:flex;align-items:center;gap:6px"><i class="ti ti-checklist" aria-hidden="true"></i> Qué hacer hoy</div>
    ${_accionesArr.length ? `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin-bottom:22px">${_accionesArr.join('')}</div>`
      : `<div style="background:#e1f5ee;border-radius:12px;padding:16px;margin-bottom:22px;color:#085041;font-size:14px;display:flex;align-items:center;gap:8px"><i class="ti ti-circle-check" aria-hidden="true"></i> ¡Todo al día! No hay nada urgente para hoy.</div>`}`

  // ── Render ───────────────────────────────────────
  document.getElementById('dash-root').innerHTML = `
    <div style="margin-bottom:6px">
      <div style="font-size:18px;font-weight:600;color:var(--color-marca-oscuro)">Hola, ${nombreUsuarioActual || 'Bienvenido'}</div>
    </div>
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
      <h2 style="margin:0;font-size:18px;font-weight:500">Dashboard</h2>
      <span style="font-size:12px;color:var(--color-text-tertiary);text-transform:capitalize">${nombreMes}</span>
    </div>

    ${quehacerHTML}

    ${alertasHTML}

    <!-- ACUMULADO DEL AÑO -->
    <div style="font-size:11px;font-weight:700;color:var(--color-marca-oscuro);text-transform:uppercase;letter-spacing:.05em;margin-bottom:10px;display:flex;align-items:center;gap:6px"><i class="ti ti-calendar-stats" aria-hidden="true"></i> Acumulado ${anioActual}</div>
    <div class="dash-kpi-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-bottom:22px">
      <div style="background:var(--color-background-primary);border:0.5px solid var(--color-border-tertiary);border-radius:12px;padding:16px;border-top:3px solid #378add">
        <div style="display:flex;align-items:center;gap:6px;margin-bottom:8px"><i class="ti ti-chart-bar" style="font-size:14px;color:#378add" aria-hidden="true"></i><span style="font-size:12px;color:var(--color-text-secondary)">Facturado en el año</span></div>
        <div style="font-size:24px;font-weight:600;line-height:1">${fmtM(facturadoAnio)}</div>
        <div style="font-size:12px;color:var(--color-text-tertiary);margin-top:5px">${pedidosAnioCount} pedido${pedidosAnioCount !== 1 ? 's' : ''}</div>
      </div>
      <div style="background:var(--color-background-primary);border:0.5px solid var(--color-border-tertiary);border-radius:12px;padding:16px;border-top:3px solid #1d9e75">
        <div style="display:flex;align-items:center;gap:6px;margin-bottom:8px"><i class="ti ti-circle-check" style="font-size:14px;color:#1d9e75" aria-hidden="true"></i><span style="font-size:12px;color:var(--color-text-secondary)">Cobrado en el año</span></div>
        <div style="font-size:24px;font-weight:600;line-height:1">${fmtM(cobradoAnio)}</div>
        <div style="font-size:12px;color:var(--color-text-tertiary);margin-top:5px">acumulado ${anioActual}</div>
      </div>
      <div style="background:var(--color-background-primary);border:0.5px solid var(--color-border-tertiary);border-radius:12px;padding:16px;border-top:3px solid #e24b4a">
        <div style="display:flex;align-items:center;gap:6px;margin-bottom:8px"><i class="ti ti-hourglass" style="font-size:14px;color:#e24b4a" aria-hidden="true"></i><span style="font-size:12px;color:var(--color-text-secondary)">Deuda acumulada</span></div>
        <div style="font-size:24px;font-weight:600;color:#e24b4a;line-height:1">${fmtM(deudaAcum)}</div>
        <div style="font-size:12px;color:var(--color-text-tertiary);margin-top:5px">${clientesDeudores} cliente${clientesDeudores !== 1 ? 's' : ''}</div>
      </div>
      <div style="background:var(--color-background-primary);border:0.5px solid var(--color-border-tertiary);border-radius:12px;padding:16px;border-top:3px solid #ba7517">
        <div style="display:flex;align-items:center;gap:6px;margin-bottom:8px"><i class="ti ti-package" style="font-size:14px;color:#ba7517" aria-hidden="true"></i><span style="font-size:12px;color:var(--color-text-secondary)">Pedidos del año</span></div>
        <div style="font-size:24px;font-weight:600;line-height:1">${pedidosAnioCount}</div>
        <div style="font-size:12px;color:var(--color-text-tertiary);margin-top:5px">ticket prom. ${fmtM(ticketPromAnio)}</div>
      </div>
    </div>

    <!-- ESTE MES -->
    <div style="font-size:11px;font-weight:700;color:var(--color-marca-oscuro);text-transform:uppercase;letter-spacing:.05em;margin-bottom:10px;display:flex;align-items:center;gap:6px"><i class="ti ti-calendar-month" aria-hidden="true"></i> Este mes — ${nombreMes}</div>
    <div class="dash-kpi-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-bottom:16px">
      ${dashMetrica('ti-chart-bar', 'Facturado este mes', fmtM(facturadoMes), pedidosMesCount + ' pedidos', '#378add')}
      ${dashMetrica('ti-circle-check', 'Cobrado este mes', fmtM(cobradoMes), cobrosMesCount + ' cobros', '#1d9e75')}
      <div style="background:var(--color-background-primary);border:0.5px solid var(--color-border-tertiary);border-radius:12px;padding:16px;border-top:3px solid #e24b4a">
        <div style="display:flex;align-items:center;gap:6px;margin-bottom:8px">
          <i class="ti ti-hourglass" style="font-size:14px;color:#e24b4a" aria-hidden="true"></i>
          <span style="font-size:12px;color:var(--color-text-secondary)">Deuda total acumulada</span>
        </div>
        <div style="font-size:24px;font-weight:500;color:#e24b4a;line-height:1">${fmtM(deudaAcum)}</div>
        <div style="font-size:12px;color:var(--color-text-tertiary);margin-top:5px">${clientesDeudores} cliente${clientesDeudores !== 1 ? 's' : ''}</div>
      </div>
      <div style="background:var(--color-background-primary);border:0.5px solid var(--color-border-tertiary);border-radius:12px;padding:16px;border-top:3px solid #ba7517">
        <div style="display:flex;align-items:center;gap:6px;margin-bottom:8px">
          <i class="ti ti-receipt" style="font-size:14px;color:#ba7517" aria-hidden="true"></i>
          <span style="font-size:12px;color:var(--color-text-secondary)">Ticket promedio</span>
        </div>
        <div style="font-size:24px;font-weight:500;line-height:1">${fmtM(ticketProm)}</div>
        <div style="font-size:12px;color:var(--color-text-tertiary);margin-top:5px">${ticketSubHTML}</div>
      </div>
    </div>

    <div style="background:var(--color-background-primary);border:0.5px solid var(--color-border-tertiary);border-radius:12px;padding:16px;margin-bottom:16px">
      <div style="font-size:11px;font-weight:500;color:var(--color-text-secondary);text-transform:uppercase;letter-spacing:.04em;margin-bottom:14px;display:flex;align-items:center;gap:6px"><i class="ti ti-git-branch" aria-hidden="true"></i> Avance de pedidos — ${nombreMes}</div>
      <div class="dash-pipeline" style="display:flex;overflow-x:auto;gap:4px;-webkit-overflow-scrolling:touch">
        ${pipelineHTML}
      </div>
    </div>

    ${objetivosHTML}

    <div style="display:grid;grid-template-columns:${esAdmin ? '1fr 2fr' : '1fr'};gap:12px;margin-bottom:16px">
      <div style="background:var(--color-background-primary);border:0.5px solid var(--color-border-tertiary);border-radius:12px;padding:16px">
        <div style="font-size:11px;font-weight:500;color:var(--color-text-secondary);text-transform:uppercase;letter-spacing:.04em;margin-bottom:14px;display:flex;align-items:center;gap:6px"><i class="ti ti-cash" aria-hidden="true"></i> Cobros por medio — este mes</div>
        ${mediosHTML}
      </div>
      ${esAdmin ? rankingHTML.replace('style="margin-bottom:20px"', 'style="margin-bottom:0"') : ''}
    </div>

    ${!esAdmin ? rankingHTML : ''}
  `
}

function dashMetrica(icono, label, valor, sub, color) {
  return `
    <div style="background:var(--color-background-primary);border:0.5px solid var(--color-border-tertiary);border-radius:12px;padding:16px;border-top:3px solid ${color}">
      <div style="display:flex;align-items:center;gap:6px;margin-bottom:8px">
        <i class="ti ${icono}" style="font-size:14px;color:${color}" aria-hidden="true"></i>
        <span style="font-size:12px;color:var(--color-text-secondary)">${label}</span>
      </div>
      <div style="font-size:24px;font-weight:500;color:var(--color-text-primary);line-height:1">${valor}</div>
      <div style="font-size:12px;color:var(--color-text-tertiary);margin-top:5px">${sub}</div>
    </div>`
}

// ── INICIO DEL CLIENTE ───────────────────────────
async function cargarInicioCliente() {
  const clienteId = clienteIdUsuario
  const cont = document.getElementById('dash-root')
  if (!clienteId) {
    cont.innerHTML = '<p class="vacio">No se encontró tu cuenta de cliente. Contactá a la empresa.</p>'
    return
  }
  cont.innerHTML = '<p style="color:var(--color-text-tertiary);font-size:13px;padding:20px;text-align:center">Cargando...</p>'

  // Nombre del cliente
  const { data: cli } = await db.from('clientes').select('razon_social').eq('id', clienteId).single()

  // Pedidos del cliente (activos)
  const { data: pedidos } = await db.from('pedidos')
    .select('id, numero, total, etapa, estado, estado_cobro, fecha_pedido, created_at, fecha_vencimiento_cobro')
    .eq('cliente_id', clienteId).not('etapa','eq','cancelado')
    .order('created_at', { ascending: false }).limit(30)

  const todos = pedidos || []
  // Pedidos por recibir (enviados, no recibidos aún)
  const porRecibir = todos.filter(p => p.etapa === 'enviado')
  // Pedidos en curso (no cobrados/finalizados)
  const enCurso = todos.filter(p => p.etapa !== 'cobrado' && p.estado !== 'cancelado').slice(0, 6)
  // Deuda — calculada en vivo a partir de los pedidos pendientes de cobro (no usamos clientes.saldo_pendiente, que no se actualiza solo)
  const deudaMapaCliente = await calcularDeudaPorCliente(clienteId)
  const deuda = deudaMapaCliente[clienteId]?.deuda || 0
  // Próximo vencimiento
  const conVenc = todos.filter(p => p.fecha_vencimiento_cobro && (p.estado_cobro !== 'cobrado') && ['facturado','enviado','recibido','cobrado'].includes(p.etapa))
    .sort((a,b) => new Date(a.fecha_vencimiento_cobro) - new Date(b.fecha_vencimiento_cobro))
  const proxVenc = conVenc[0]?.fecha_vencimiento_cobro

  // Objetivo mensual en kg (el cliente solo lo ve)
  const { data: cliObj } = await db.from('clientes').select('objetivo_kg_mensual').eq('id', clienteId).single()
  const { kg: kgMes, cant: cantKgMes } = await calcularKgMesCliente(clienteId)
  const barraObjetivo = renderBarraObjetivo(clienteId, cliObj?.objetivo_kg_mensual || 0, kgMes, cantKgMes, 'cliente')

  cont.innerHTML = `
    <div style="margin-bottom:6px">
      <div style="font-size:18px;font-weight:600;color:var(--color-marca-oscuro)">Hola, ${cli?.razon_social || 'Cliente'}</div>
      <div style="font-size:12px;color:var(--color-text-tertiary)">Bienvenido</div>
    </div>

    <button onclick="navMovil('pedidos'); setTimeout(()=>nuevoPedido(),100)" class="btn-cliente-pedir">
      <i class="ti ti-plus" aria-hidden="true"></i> Hacer un pedido
    </button>

    ${barraObjetivo}

    ${porRecibir.length > 0 ? `
      <div class="cli-bloque-t">PEDIDOS POR RECIBIR</div>
      ${porRecibir.map(p => `
        <div class="cli-alert-recibir">
          <div class="cli-alert-top"><i class="ti ti-truck" aria-hidden="true"></i> Pedido #${p.numero} llegó — confirmá la recepción</div>
          <button onclick="marcarRecibido('${p.id}')" class="cli-btn-confirmar"><i class="ti ti-circle-check" aria-hidden="true"></i> Ir a confirmar recepción</button>
        </div>`).join('')}` : ''}

    <div class="cli-bloque-t">MI CUENTA</div>
    <div class="cli-deuda-card" onclick="navMovil('cobranza')">
      <div>
        <div style="font-size:10px;color:var(--color-text-tertiary)">Saldo pendiente</div>
        <div style="font-size:19px;font-weight:700;color:${deuda > 0 ? '#e24b4a' : '#1d9e75'}">${fmtM(deuda)}</div>
        ${proxVenc ? `<div style="font-size:10px;color:#ba7517;margin-top:3px">Vence el ${formatFecha(proxVenc)}</div>` : ''}
      </div>
      <i class="ti ti-chevron-right" style="color:#ccc;font-size:20px" aria-hidden="true"></i>
    </div>

    <div class="cli-bloque-t">MIS PEDIDOS EN CURSO</div>
    ${enCurso.length === 0 ? '<p class="vacio">No tenés pedidos en curso</p>' : enCurso.map(p => `
      <div class="cli-ped-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
          <span style="font-size:13px;font-weight:600">#${p.numero} · ${formatFecha(p.fecha_pedido||p.created_at)}</span>
          <span style="font-size:13px;font-weight:600;color:var(--color-marca-oscuro)">${fmtM(p.total)}</span>
        </div>
        ${renderTrackCliente(p)}
        <button onclick="descargarPDF('${p.id}')" class="btn-secundario" style="width:100%;margin-top:10px;font-size:12px;padding:8px"><i class="ti ti-file-download" aria-hidden="true"></i> Descargar PDF</button>
      </div>`).join('')}`
}

// Estado simplificado para el cliente
function estadoClienteSimple(p) {
  // pendiente_aprobacion -> Pendiente; confirmado/facturado -> Aceptado; enviado -> En camino; recibido/cobrado -> Entregado
  if (p.estado === 'pendiente_aprobacion') return 0  // Pendiente
  if (p.etapa === 'enviado') return 2                 // En camino
  if (p.etapa === 'recibido' || p.etapa === 'cobrado') return 3 // Entregado
  return 1                                            // Aceptado (confirmado/facturado)
}

function renderTrackCliente(p) {
  const paso = estadoClienteSimple(p)
  const pasos = ['Pedido', 'Aceptado', 'En camino', 'Entregado']
  // El "Pendiente" se muestra distinto
  if (paso === 0) {
    return `<div style="font-size:11px;color:#633806;background:#faeeda;border-radius:8px;padding:7px 10px"><i class="ti ti-clock" aria-hidden="true"></i> Pendiente — esperando que la empresa lo acepte</div>`
  }
  return `<div class="cli-track">
    ${pasos.map((label, i) => `
      <div class="cli-track-paso">
        ${i > 0 ? `<div class="cli-track-linea ${i <= paso ? 'ok' : ''}"></div>` : ''}
        <div class="cli-track-dot ${i < paso ? 'ok' : (i === paso ? 'now' : '')}">${i < paso ? '<i class="ti ti-check" aria-hidden="true"></i>' : (i+1)}</div>
        <div class="cli-track-label ${i === paso ? 'now' : ''}">${label}</div>
      </div>`).join('')}
  </div>`
}

function renderDashAlertas(vencidos, porVencer, atascados, alertasPend) {
  const items = []

  if (alertasPend?.length > 0) {
    items.push({
      color:'#e24b4a', bg:'#fcebeb', icono:'ti-alert-triangle',
      texto:`<b>${alertasPend.length} problema${alertasPend.length!==1?'s':''} de recepción sin responder</b>`,
      onclick:`onclick="mostrarSeccion('problemas')"`
    })
  }
  if (vencidos?.length > 0) {
    const total = vencidos.reduce((s,p) => s+(Number(p.total)-Number(p.monto_cobrado||0)), 0)
    items.push({
      color:'#e24b4a', bg:'#fcebeb', icono:'ti-calendar-x',
      texto:`<b>${vencidos.length} cobro${vencidos.length!==1?'s':''} vencido${vencidos.length!==1?'s':''} — ${fmtM(total)}</b><br>
        <span style="font-size:12px">${vencidos.slice(0,3).map(p=>`#${p.numero} · ${p.clientes?.razon_social}`).join(' · ')}${vencidos.length>3?' y más...':''}</span>`,
      onclick:`onclick="mostrarSeccion('cobranza')"`
    })
  }
  if (porVencer?.length > 0) {
    const total = porVencer.reduce((s,p) => s+(Number(p.total)-Number(p.monto_cobrado||0)), 0)
    items.push({
      color:'#ba7517', bg:'#faeeda', icono:'ti-clock',
      texto:`<b>${porVencer.length} cobro${porVencer.length!==1?'s':''} vencen en 7 días — ${fmtM(total)}</b><br>
        <span style="font-size:12px">${porVencer.slice(0,3).map(p=>`#${p.numero} · ${p.clientes?.razon_social} · ${formatFecha(p.fecha_vencimiento_cobro)}`).join('<br>')}</span>`,
      onclick:`onclick="mostrarSeccion('cobranza')"`
    })
  }
  if (atascados?.length > 0) {
    items.push({
      color:'#378add', bg:'#e3f2fd', icono:'ti-alert-triangle',
      texto:`<b>${atascados.length} pedido${atascados.length!==1?'s':''} facturado${atascados.length!==1?'s':''} sin enviar hace +3 días</b><br>
        <span style="font-size:12px">${atascados.slice(0,3).map(p=>`#${p.numero} · ${p.clientes?.razon_social}`).join(' · ')}</span>`,
      onclick:`onclick="mostrarSeccion('logistica')"`
    })
  }

  if (items.length === 0) return `
    <div style="background:#e1f5ee;border-radius:10px;padding:10px 14px;margin-bottom:14px;display:flex;align-items:center;gap:8px;font-size:13px;color:#085041">
      <i class="ti ti-circle-check" style="font-size:15px" aria-hidden="true"></i>
      Todo al día — sin alertas urgentes
    </div>`

  return items.map(a => `
    <div ${a.onclick} style="background:${a.bg};border:1px solid ${a.color}40;border-left:4px solid ${a.color};border-radius:10px;padding:12px 14px;margin-bottom:10px;display:flex;align-items:flex-start;gap:10px;font-size:13px;color:${a.color};cursor:pointer">
      <i class="ti ${a.icono}" style="font-size:15px;margin-top:1px;flex-shrink:0" aria-hidden="true"></i>
      <div>${a.texto}</div>
    </div>`).join('')
}

function fmtM(n) {
  return '$' + Number(n||0).toLocaleString('es-AR', { minimumFractionDigits:0, maximumFractionDigits:0 })
}

// Abreviado para gráficos: $6.9M, $890K, $450
function fmtAbrev(n) {
  const v = Number(n) || 0
  if (v >= 1000000) return '$' + (v/1000000).toFixed(1).replace(/\.0$/, '') + 'M'
  if (v >= 1000)    return '$' + Math.round(v/1000) + 'K'
  return '$' + Math.round(v)
}

// ── PEDIDOS ──────────────────────────────────────
function mostrarVistaPedidos(vista) {
  document.getElementById('vista-lista-pedidos').style.display   = vista === 'lista'   ? 'block' : 'none'
  document.getElementById('vista-detalle-pedido').style.display  = vista === 'detalle' ? 'block' : 'none'
  document.getElementById('vista-nuevo-pedido').style.display    = vista === 'nuevo'   ? 'block' : 'none'
  document.getElementById('vista-resumen-pedido').style.display  = vista === 'resumen' ? 'block' : 'none'
}


async function cargarEnvios() {
  const { data: envios } = await db.from('envios')
    .select('id, numero, estado, vehiculo, fecha_salida, fecha_llegada, perfiles(nombre_completo)')
    .order('created_at', { ascending: false }).limit(20)

  const html = envios && envios.length > 0
    ? `<table class="tabla"><thead><tr><th>#</th><th>Repartidor</th><th>Vehículo</th><th>Estado</th><th>Salida</th></tr></thead><tbody>
      ${envios.map(e => `<tr>
        <td><b>#${e.numero}</b></td>
        <td>${e.perfiles?.nombre_completo || '-'}</td>
        <td>${e.vehiculo || '-'}</td>
        <td>${badgeEnvio(e.estado)}</td>
        <td>${e.fecha_salida ? formatFecha(e.fecha_salida) : '-'}</td>
      </tr>`).join('')}</tbody></table>`
    : '<p class="vacio">No hay envíos registrados</p>'

  document.getElementById('lista-envios').innerHTML = html
}

// ── CLIENTES ─────────────────────────────────────
// Calcula la deuda (y la deuda vencida) en vivo a partir de los pedidos pendientes de cobro.
// No usamos clientes.saldo_pendiente / clientes.bloqueado porque no se actualizan solos.
// Sin clienteId: devuelve un mapa { [cliente_id]: { deuda, vencida } } de todos los clientes.
// Con clienteId: devuelve el mismo mapa pero solo para ese cliente.
async function calcularDeudaPorCliente(clienteId = null) {
  const hoyStr = new Date().toISOString().split('T')[0]
  // Solo cuentan como deuda los pedidos ya facturados (facturado/enviado/recibido/cobrado),
  // no los recién creados sin facturar.
  let q = db.from('pedidos').select('cliente_id, total, monto_cobrado, fecha_vencimiento_cobro')
    .or('estado_cobro.is.null,estado_cobro.eq.pendiente,estado_cobro.eq.parcial').neq('etapa', 'cancelado')
    .in('etapa', ['facturado', 'enviado', 'recibido', 'cobrado'])
  if (clienteId) q = q.eq('cliente_id', clienteId)
  const { data: pedidos } = await q

  const mapa = {}
  ;(pedidos || []).forEach(p => {
    if (!mapa[p.cliente_id]) mapa[p.cliente_id] = { deuda: 0, vencida: 0 }
    const saldo = Number(p.total) - Number(p.monto_cobrado || 0)
    mapa[p.cliente_id].deuda += saldo
    if (p.fecha_vencimiento_cobro && p.fecha_vencimiento_cobro < hoyStr) mapa[p.cliente_id].vencida += saldo
  })
  return mapa
}

async function cargarClientes() {
  mostrarVistaClientes('lista')
  const rol = await cargarRolUsuario()

  let query = db.from('clientes').select('id, razon_social, telefono, email, activo, objetivo_kg_mensual').order('razon_social')
  // El vendedor solo ve sus clientes
  if (rol === 'vendedor') query = query.eq('vendedor_id', usuarioActual.id)

  const { data, error } = await query
  if (error) { console.error(error); return }

  // Kg comprados este mes (recibido/cobrado) para el recuadro de cada tarjeta
  const ahora = new Date()
  const primerDia = new Date(ahora.getFullYear(), ahora.getMonth(), 1).toISOString().split('T')[0]
  const { data: pedidosMes } = await db.from('pedidos').select('cliente_id, total_kg')
    .in('etapa', ['recibido', 'cobrado']).gte('fecha_pedido', primerDia)
  const kgPorCliente = {}
  ;(pedidosMes || []).forEach(p => { kgPorCliente[p.cliente_id] = (kgPorCliente[p.cliente_id] || 0) + (Number(p.total_kg) || 0) })

  // Deuda — calculada en vivo a partir de los pedidos pendientes de cobro (no usamos clientes.saldo_pendiente, que no se actualiza solo)
  const deudaMapa = await calcularDeudaPorCliente()

  clientesCache = (data || []).map(c => ({ ...c, kgMes: kgPorCliente[c.id] || 0, deuda: deudaMapa[c.id]?.deuda || 0 }))
  renderizarListaClientes(clientesCache)
}
function renderizarListaClientes(clientes) {
  const lista = document.getElementById('lista-clientes')
  if (!clientes || clientes.length === 0) { lista.innerHTML = '<p class="vacio">No hay clientes cargados</p>'; return }
  lista.innerHTML = clientes.map(c => {
    const obj = Number(c.objetivo_kg_mensual) || 0
    const kg  = Number(c.kgMes) || 0
    const pct = obj > 0 ? Math.min(100, Math.round((kg / obj) * 100)) : 0
    const cumplido = obj > 0 && pct >= 100

    const recuadroKg = obj > 0 ? `
        <div style="background:${cumplido ? '#eaf3de' : '#e6f1fb'};border-radius:8px;padding:8px 10px;margin-top:10px;display:flex;align-items:center;justify-content:space-between">
          <div>
            <span style="font-size:15px;font-weight:500;color:${cumplido ? '#27500a' : '#0c447c'}">${kg.toLocaleString('es-AR')}</span>
            <span style="font-size:12px;color:${cumplido ? '#3b6d11' : '#185fa5'}"> / ${obj.toLocaleString('es-AR')} kg</span>
          </div>
          ${cumplido
            ? `<span style="font-size:11px;font-weight:500;color:#3b6d11"><i class="ti ti-check" aria-hidden="true"></i> Cumplido</span>`
            : `<div style="display:flex;align-items:center;gap:6px">
                <div style="background:rgba(255,255,255,0.6);border-radius:20px;height:5px;width:50px;overflow:hidden">
                  <div style="width:${pct}%;height:100%;background:#378add;border-radius:20px"></div>
                </div>
                <span style="font-size:11px;font-weight:500;color:#185fa5">${pct}%</span>
              </div>`}
        </div>` : `
        <div style="background:var(--color-background-tertiary);border-radius:8px;padding:8px 10px;margin-top:10px;display:flex;align-items:center;justify-content:space-between">
          <span style="font-size:15px;font-weight:500;color:var(--color-text-primary)">${kg.toLocaleString('es-AR')} kg <span style="font-size:11px;font-weight:400;color:var(--color-text-tertiary)">este mes</span></span>
          <span style="font-size:11px;color:var(--color-text-tertiary)">Sin objetivo</span>
        </div>`

    const iconosContacto = `
        <div style="display:flex;gap:6px;flex-shrink:0;margin-left:8px">
          ${waLink(c.telefono) ? `<a href="${waLink(c.telefono)}" onclick="event.stopPropagation()" target="_blank" style="width:30px;height:30px;border-radius:8px;background:#e1f5ee;color:#085041;display:flex;align-items:center;justify-content:center;font-size:15px"><i class="ti ti-brand-whatsapp" aria-hidden="true"></i></a>` : ''}
          ${c.email ? `<a href="mailto:${c.email}" onclick="event.stopPropagation()" style="width:30px;height:30px;border-radius:8px;background:#e3f2fd;color:#185fa5;display:flex;align-items:center;justify-content:center;font-size:15px"><i class="ti ti-mail" aria-hidden="true"></i></a>` : ''}
        </div>`

    return `
    <div class="cliente-card" onclick="abrirFichaCliente('${c.id}')">
      <div class="cliente-card-info">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:4px">
          <div class="cliente-nombre" style="margin-bottom:0">${c.razon_social}</div>
          ${iconosContacto}
        </div>
        <div class="cliente-tel"><i class="ti ti-phone" aria-hidden="true"></i> ${c.telefono || 'Sin teléfono'}</div>
        <div class="cliente-saldo ${Number(c.deuda) > 0 ? 'saldo-deuda' : 'saldo-ok'}">
          ${Number(c.deuda) > 0 ? '<i class="ti ti-coin" aria-hidden="true"></i> Saldo: $' + Number(c.deuda).toLocaleString('es-AR') + ' pendiente' : '<i class="ti ti-circle-check" aria-hidden="true"></i> Sin deuda'}
        </div>
        ${recuadroKg}
      </div>
      <div class="cliente-card-arrow">›</div>
    </div>`
  }).join('')
}
function filtrarClientes() {
  const b = document.getElementById('buscador-clientes').value.toLowerCase()
  renderizarListaClientes(clientesCache.filter(c => c.razon_social.toLowerCase().includes(b)))
}
async function abrirFichaCliente(id) {
  mostrarVistaClientes('ficha')
  const { data: c } = await db.from('clientes').select('*').eq('id', id).single()
  if (!c) return
  clienteEditandoId = id
  const formasPago = [c.pago_efectivo ? 'Efectivo' : null, c.pago_cheque ? 'Cheque' : null, c.pago_transferencia ? 'Transferencia' : null].filter(Boolean).join(', ') || 'No especificado'
  // Botón para asignar/editar el objetivo mensual (solo empresa/vendedor; el cliente nunca llega a esta vista)
  const objetivoActualFicha = Number(c.objetivo_kg_mensual) || 0
  const botonObjetivoFicha = rolUsuarioActual !== 'cliente' ? `
    <button onclick="abrirEditarObjetivo('${id}', ${objetivoActualFicha})" style="width:100%;background:#eef7fc;border:1px solid #b3ddf2;border-radius:8px;padding:10px;font-size:12px;color:var(--color-marca-oscuro);cursor:pointer;font-weight:600;margin-bottom:16px;display:flex;align-items:center;justify-content:center;gap:6px">
      <i class="ti ${objetivoActualFicha > 0 ? 'ti-edit' : 'ti-target-arrow'}" aria-hidden="true"></i>
      ${objetivoActualFicha > 0 ? `Editar objetivo mensual (${objetivoActualFicha.toLocaleString('es-AR')} kg)` : 'Asignar objetivo mensual'}
    </button>` : ''
  document.getElementById('contenido-ficha-cliente').innerHTML = `
    ${botonObjetivoFicha}
    <div style="display:flex;gap:6px;margin-bottom:14px;flex-wrap:wrap">
      <button id="ficha-tab-datos" class="ficha-tab activo" onclick="cambiarTabFicha('datos')"><i class="ti ti-user" aria-hidden="true"></i> Datos</button>
      <button id="ficha-tab-historial" class="ficha-tab" onclick="cambiarTabFicha('historial')"><i class="ti ti-history" aria-hidden="true"></i> Historial</button>
      <button id="ficha-tab-cuenta" class="ficha-tab" onclick="cambiarTabFicha('cuenta')"><i class="ti ti-report-money" aria-hidden="true"></i> Estado de cuenta</button>
    </div>

    <div id="ficha-panel-datos">
      <div class="form-card">
        <div class="ficha-nombre">${c.razon_social}</div>
        ${c.activo ? '<span class="badge badge-verde">Activo</span>' : '<span class="badge badge-rojo">Inactivo</span>'}
        <div class="form-seccion">DATOS BÁSICOS</div>
        <div class="ficha-fila"><span>CUIT</span><span>${c.cuit || '-'}</span></div>
        <div class="ficha-fila"><span>Teléfono</span><span>${c.telefono || '-'} ${waLink(c.telefono) ? `<a href="${waLink(c.telefono)}" target="_blank" class="btn-whatsapp"><i class="ti ti-brand-whatsapp" aria-hidden="true"></i></a>` : ''}</span></div>
        <div class="ficha-fila"><span>Email</span><span>${c.email || '-'}</span></div>
        <div class="ficha-fila"><span>Dirección</span><span>${c.direccion || '-'}</span></div>
        <div class="ficha-fila"><span>Localidad</span><span>${c.localidad || '-'}, ${c.provincia || '-'}</span></div>
        <div class="form-seccion">CONDICIÓN FISCAL</div>
        <div class="ficha-fila"><span>Condición IVA</span><span>${c.condicion_iva?.replace(/_/g,' ') || '-'}</span></div>
        <div class="ficha-fila"><span>Facturación</span><span>${labelFacturacion(c.condicion_factura, c.pct_remito, c.pct_factura)}</span></div>
        <div class="ficha-fila"><span>Alícuota IVA</span><span>${c.alicuota_iva}%</span></div>
        <div class="form-seccion">BENEFICIO COMERCIAL</div>
        <div class="ficha-fila"><span>Descuento precio</span><span>${c.descuento_pct}%</span></div>
        <div class="ficha-fila"><span>Bonificación producto</span><span>${c.bonificacion_pct}%</span></div>
        <div class="form-seccion">CONDICIONES DE PAGO</div>
        <div class="ficha-fila"><span>Plazo factura</span><span>${c.dias_venc_factura ?? c.dias_vencimiento ?? 0} días</span></div>
        <div class="ficha-fila"><span>Plazo remito</span><span>${c.dias_venc_remito ?? c.dias_vencimiento ?? 0} días</span></div>
        <div class="ficha-fila"><span>Formas de pago</span><span>${formasPago}</span></div>
        ${c.observaciones ? `<div class="form-seccion">OBSERVACIONES</div><div class="ficha-obs">${c.observaciones}</div>` : ''}
      </div>
    </div>

    <div id="ficha-panel-historial" style="display:none">
      <div class="hist-layout">
        <div class="hist-lista-col">
          <div id="ficha-historial-lista"><p class="vacio">Cargando...</p></div>
        </div>
        <div class="hist-detalle-col">
          <div id="ficha-historial-detalle" class="form-card" style="min-height:200px;display:flex;align-items:center;justify-content:center;color:var(--color-text-tertiary);font-size:13px;text-align:center">
            <div><i class="ti ti-arrow-left" style="font-size:22px;display:block;margin-bottom:8px;opacity:0.5"></i>Elegí un pedido de la lista<br>para ver su detalle</div>
          </div>
        </div>
      </div>
    </div>

    <div id="ficha-panel-cuenta" style="display:none">
      <div id="estado-cuenta-cont"><p class="vacio">Cargando...</p></div>
    </div>`
}

// Abre un pedido desde el historial del cliente: primero va a la sección Pedidos
function abrirPedidoDesdeCliente(id) {
  mostrarSeccion('pedidos')
  setTimeout(() => abrirPedido(id), 150)
}

// Cambiar entre las solapas Datos / Historial de la ficha del cliente
function cambiarTabFicha(tab) {
  document.getElementById('ficha-panel-datos').style.display     = tab === 'datos' ? 'block' : 'none'
  document.getElementById('ficha-panel-historial').style.display = tab === 'historial' ? 'block' : 'none'
  document.getElementById('ficha-panel-cuenta').style.display    = tab === 'cuenta' ? 'block' : 'none'
  document.getElementById('ficha-tab-datos').classList.toggle('activo', tab === 'datos')
  document.getElementById('ficha-tab-historial').classList.toggle('activo', tab === 'historial')
  document.getElementById('ficha-tab-cuenta').classList.toggle('activo', tab === 'cuenta')
  if (tab === 'historial') cargarHistorialCliente()
  if (tab === 'cuenta') cargarEstadoCuenta()
}

// ── ESTADO DE CUENTA DEL CLIENTE ──────────────────
// Junta los pedidos pendientes de cobro con sus fechas de vencimiento.
async function _datosEstadoCuenta(clienteId) {
  const { data: cli } = await db.from('clientes').select('razon_social, cuit, telefono, dias_vencimiento, dias_venc_factura, dias_venc_remito').eq('id', clienteId).single()
  const { data: pedidos } = await db.from('pedidos')
    .select('numero, total, monto_cobrado, fecha_pedido, fecha_vencimiento_cobro, estado_cobro, etapa')
    .eq('cliente_id', clienteId)
    .neq('estado', 'cancelado')
    .in('etapa', ['facturado', 'enviado', 'recibido', 'cobrado'])
    .or('estado_cobro.is.null,estado_cobro.eq.pendiente,estado_cobro.eq.parcial')
    .order('fecha_vencimiento_cobro', { ascending: true })

  const hoy = new Date(); hoy.setHours(0, 0, 0, 0)
  const filas = []
  ;(pedidos || []).forEach(p => {
    const pendiente = Number(p.total) - Number(p.monto_cobrado || 0)
    if (pendiente <= 0.01) return  // ya está pago
    let diasVenc = null, estado = 'sin fecha', color = '#888'
    if (p.fecha_vencimiento_cobro) {
      const fv = new Date(p.fecha_vencimiento_cobro + 'T00:00:00')
      diasVenc = Math.round((fv - hoy) / 86400000)
      if (diasVenc < 0)       { estado = `Vencido hace ${-diasVenc} día${-diasVenc !== 1 ? 's' : ''}`; color = '#c0392b' }
      else if (diasVenc === 0){ estado = 'Vence hoy'; color = '#ba7517' }
      else if (diasVenc <= 3) { estado = `Vence en ${diasVenc} día${diasVenc !== 1 ? 's' : ''}`; color = '#ba7517' }
      else                    { estado = `Vence en ${diasVenc} días`; color = '#1d8f6a' }
    }
    filas.push({
      numero: p.numero, fecha: p.fecha_pedido, venc: p.fecha_vencimiento_cobro,
      total: Number(p.total), cobrado: Number(p.monto_cobrado || 0), pendiente,
      diasVenc, estado, color, parcial: p.estado_cobro === 'parcial'
    })
  })

  const totalDeuda = filas.reduce((s, f) => s + f.pendiente, 0)
  const totalVencido = filas.filter(f => f.diasVenc !== null && f.diasVenc < 0).reduce((s, f) => s + f.pendiente, 0)
  return { cli, filas, totalDeuda, totalVencido }
}

async function cargarEstadoCuenta() {
  const cont = document.getElementById('estado-cuenta-cont')
  if (!cont || !clienteEditandoId) return
  cont.innerHTML = '<p class="vacio">Cargando...</p>'
  const { cli, filas, totalDeuda, totalVencido } = await _datosEstadoCuenta(clienteEditandoId)

  if (filas.length === 0) {
    cont.innerHTML = `
      <div class="form-card" style="text-align:center;padding:30px 20px">
        <i class="ti ti-circle-check" style="font-size:32px;color:#1d9e75;display:block;margin-bottom:8px"></i>
        <div style="font-weight:600;color:#1d8f6a">${cli?.razon_social || 'El cliente'} está al día</div>
        <div style="font-size:13px;color:var(--color-text-tertiary);margin-top:4px">No tiene pedidos pendientes de cobro</div>
      </div>`
    return
  }

  cont.innerHTML = `
    <div class="form-card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;flex-wrap:wrap;gap:10px">
        <div>
          <div style="font-size:11px;color:var(--color-text-tertiary)">Total adeudado</div>
          <div style="font-size:24px;font-weight:700;color:#c0392b">${fmtM(totalDeuda)}</div>
          ${totalVencido > 0 ? `<div style="font-size:12px;color:#c0392b"><i class="ti ti-alert-circle"></i> Vencido: ${fmtM(totalVencido)}</div>` : '<div style="font-size:12px;color:#1d8f6a">Nada vencido todavía</div>'}
        </div>
        <button onclick="estadoCuentaPDF()" class="btn-secundario" style="font-size:13px;padding:9px 14px"><i class="ti ti-file-download" aria-hidden="true"></i> Estado de cuenta PDF</button>
      </div>
      <div style="overflow-x:auto">
        <table class="ec-tabla">
          <thead><tr><th>Pedido</th><th>Fecha</th><th>Vence</th><th>Pendiente</th><th>Estado</th></tr></thead>
          <tbody>
            ${filas.map(f => `<tr>
              <td class="l"><b>#${f.numero}</b></td>
              <td>${formatFecha(f.fecha)}</td>
              <td>${f.venc ? formatFecha(f.venc) : '-'}</td>
              <td class="r"><b>${fmtM(f.pendiente)}</b>${f.parcial ? `<br><span style="font-size:10px;color:var(--color-text-tertiary)">de ${fmtM(f.total)}</span>` : ''}</td>
              <td class="r" style="color:${f.color};font-weight:600;font-size:12px">${f.estado}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>`
}

async function estadoCuentaPDF() {
  if (!clienteEditandoId) return
  const { cli, filas, totalDeuda, totalVencido } = await _datosEstadoCuenta(clienteEditandoId)
  if (filas.length === 0) { avisar('El cliente no tiene deuda pendiente', 'info'); return }

  const hoyStr = new Date().toLocaleDateString('es-AR')
  const html = `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><title>Estado de cuenta — ${cli?.razon_social || ''}</title>
  <style>
    * { box-sizing:border-box; }
    body { font-family:'Segoe UI', Arial, sans-serif; color:#222; margin:0; padding:32px; max-width:780px; font-size:13px; }
    .head { display:flex; justify-content:space-between; align-items:flex-start; border-bottom:3px solid #0d8fd1; padding-bottom:16px; margin-bottom:20px; }
    .head h1 { font-size:20px; color:#0c447c; margin:0 0 2px; }
    .head .coop { font-size:12px; color:#666; }
    .head-r { text-align:right; }
    .head-r .t { font-size:16px; font-weight:bold; color:#0d8fd1; }
    .head-r .f { font-size:11px; color:#888; margin-top:2px; }
    .box { background:#f7f9fb; border-radius:8px; padding:12px 16px; margin-bottom:18px; }
    .box .fila { display:flex; justify-content:space-between; padding:2px 0; font-size:12px; }
    .box .fila span:first-child { color:#888; }
    table { width:100%; border-collapse:collapse; font-size:12px; }
    th { background:#0d8fd1; color:#fff; padding:9px 10px; text-align:left; font-size:11px; }
    th.r, td.r { text-align:right; }
    td { padding:8px 10px; border-bottom:1px solid #eee; }
    tbody tr:nth-child(even) { background:#f7f9fb; }
    .tot { margin-top:16px; margin-left:auto; width:300px; }
    .tot .fila { display:flex; justify-content:space-between; padding:5px 0; font-size:13px; border-bottom:1px solid #f0f0f0; }
    .tot .total { font-size:17px; font-weight:bold; color:#c0392b; border-top:2px solid #0d8fd1; border-bottom:none; padding-top:8px; }
    .footer { margin-top:30px; padding-top:14px; border-top:1px solid #eee; font-size:10px; color:#aaa; text-align:center; }
  </style></head><body>
    <div class="head">
      <div><h1>La Cabaña</h1><div class="coop">Cooperativa de Trabajo</div></div>
      <div class="head-r"><div class="t">Estado de cuenta</div><div class="f">${hoyStr}</div></div>
    </div>
    <div class="box">
      <div class="fila"><span>Cliente</span><span><b>${cli?.razon_social || '-'}</b></span></div>
      <div class="fila"><span>CUIT</span><span>${cli?.cuit || '-'}</span></div>
      <div class="fila"><span>Plazo de pago</span><span>Factura ${cli?.dias_venc_factura ?? cli?.dias_vencimiento ?? 0} días · Remito ${cli?.dias_venc_remito ?? cli?.dias_vencimiento ?? 0} días</span></div>
    </div>
    <table>
      <thead><tr><th>Pedido</th><th>Fecha</th><th>Vencimiento</th><th class="r">Pendiente</th><th class="r">Estado</th></tr></thead>
      <tbody>
        ${filas.map(f => `<tr>
          <td><b>#${f.numero}</b></td>
          <td>${formatFecha(f.fecha)}</td>
          <td>${f.venc ? formatFecha(f.venc) : '-'}</td>
          <td class="r"><b>$${f.pendiente.toLocaleString('es-AR')}</b>${f.parcial ? `<br><span style="font-size:9px;color:#999">pago parcial de $${f.total.toLocaleString('es-AR')}</span>` : ''}</td>
          <td class="r" style="color:${f.color};font-weight:bold">${f.estado}</td>
        </tr>`).join('')}
      </tbody>
    </table>
    <div class="tot">
      ${totalVencido > 0 ? `<div class="fila"><span>Vencido</span><span style="color:#c0392b;font-weight:bold">$${totalVencido.toLocaleString('es-AR')}</span></div>` : ''}
      <div class="fila total"><span>TOTAL ADEUDADO</span><span>$${totalDeuda.toLocaleString('es-AR')}</span></div>
    </div>
    <div class="footer">La Cabaña — Cooperativa de Trabajo · Estado de cuenta generado el ${new Date().toLocaleString('es-AR')}</div>
  </body></html>`

  const nombre = `Estado-cuenta-${(cli?.razon_social || 'cliente').replace(/\s+/g, '-')}.pdf`

  // Sin librerías: abrir ventana para imprimir
  if (!window.jspdf || !window.html2canvas) {
    const v = window.open('', '_blank'); v.document.write(html); v.document.close()
    return
  }
  avisar('Generando PDF...', 'info')
  const contPDF = document.createElement('div')
  contPDF.style.cssText = 'position:fixed;left:-9999px;top:0;width:780px;background:#fff;'
  const bodyMatch = html.match(/<body>([\s\S]*?)<\/body>/i)
  const styleMatch = html.match(/<style>([\s\S]*?)<\/style>/i)
  contPDF.innerHTML = (styleMatch ? '<style>' + styleMatch[1] + '</style>' : '') + (bodyMatch ? bodyMatch[1] : html)
  document.body.appendChild(contPDF)
  try {
    const canvas = await html2canvas(contPDF, { scale: 2, backgroundColor: '#ffffff', useCORS: true })
    const { jsPDF } = window.jspdf
    const pdf = new jsPDF('p', 'mm', 'a4')
    const pw = pdf.internal.pageSize.getWidth(), ph = pdf.internal.pageSize.getHeight()
    const imgW = pw, imgH = (canvas.height * imgW) / canvas.width
    let heightLeft = imgH, position = 0
    const imgData = canvas.toDataURL('image/jpeg', 0.92)
    pdf.addImage(imgData, 'JPEG', 0, position, imgW, imgH); heightLeft -= ph
    while (heightLeft > 0) { position -= ph; pdf.addPage(); pdf.addImage(imgData, 'JPEG', 0, position, imgW, imgH); heightLeft -= ph }
    const blob = pdf.output('blob')
    const file = new File([blob], nombre, { type: 'application/pdf' })
    document.getElementById('modal-aviso').style.display = 'none'
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: `Estado de cuenta — ${cli?.razon_social || ''}` }) } catch (e) {}
    } else {
      const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = nombre; a.click(); URL.revokeObjectURL(url)
    }
  } catch (e) {
    avisar('No se pudo generar el PDF: ' + e.message)
  } finally {
    document.body.removeChild(contPDF)
  }
}

let _histPedidosCache = []
let _histHistCache = {}

// Carga la lista de pedidos del cliente (columna izquierda)
async function cargarHistorialCliente() {
  const cont = document.getElementById('ficha-historial-lista')
  if (!cont || !clienteEditandoId) return
  cont.innerHTML = '<p class="vacio">Cargando...</p>'

  const { data: pedidos } = await db.from('pedidos')
    .select('id, numero, total, etapa, estado_cobro, fecha_pedido, created_at')
    .eq('cliente_id', clienteEditandoId).neq('estado','cancelado')
    .order('created_at', { ascending: false })

  if (!pedidos || pedidos.length === 0) {
    cont.innerHTML = '<p class="vacio">Este cliente todavía no tiene pedidos</p>'
    return
  }
  _histPedidosCache = pedidos

  // Traer el historial de todos sus pedidos de una (para mostrarlo en el detalle)
  const ids = pedidos.map(p => p.id)
  const { data: hist } = await db.from('historial_pedido')
    .select('pedido_id, accion, detalle, created_at, perfiles(nombre_completo)')
    .in('pedido_id', ids).order('created_at', { ascending: false })
  _histHistCache = {}
  ;(hist||[]).forEach(h => {
    if (!_histHistCache[h.pedido_id]) _histHistCache[h.pedido_id] = []
    _histHistCache[h.pedido_id].push(h)
  })

  const etapaBadge = { pendiente_aprobacion:['Pendiente','#faeeda','#633806'], confirmado:['Confirmado','#e6f1fb','#0c447c'], facturado:['Facturado','#e6f1fb','#0c447c'], enviado:['En camino','#e6f1fb','#0c447c'], recibido:['Entregado','#e6f6ee','#0f6b4d'], cobrado:['Cobrado','#e6f6ee','#0f6b4d'] }

  cont.innerHTML = '<div style="font-size:10px;font-weight:600;color:var(--color-text-tertiary);text-transform:uppercase;letter-spacing:.04em;margin-bottom:8px">Pedidos del cliente</div>' +
    pedidos.map(p => {
      const badge = etapaBadge[p.etapa] || ['—','#f3f4f6','#555']
      return `
      <div class="hist-ped-item" data-id="${p.id}" onclick="verDetalleHistPedido('${p.id}')" style="background:#fff;border:0.5px solid var(--color-border-tertiary);border-radius:10px;padding:11px 13px;margin-bottom:8px;cursor:pointer">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <div style="font-size:13px;font-weight:600;color:var(--color-marca-oscuro)">Pedido #${p.numero}</div>
          <span style="background:${badge[1]};color:${badge[2]};font-size:9px;padding:2px 7px;border-radius:5px;font-weight:600">${badge[0]}</span>
        </div>
        <div style="font-size:11px;color:var(--color-text-tertiary);margin-top:3px">${formatFecha(p.fecha_pedido || p.created_at)} · $${Number(p.total).toLocaleString('es-AR')}</div>
      </div>`
    }).join('')

  // Abrir automáticamente el primero (más reciente)
  if (pedidos.length > 0) verDetalleHistPedido(pedidos[0].id)
}

// Muestra el detalle (solo lectura) de un pedido en la columna derecha
async function verDetalleHistPedido(id) {
  // Resaltar el seleccionado en la lista
  document.querySelectorAll('.hist-ped-item').forEach(el => {
    const sel = el.dataset.id === id
    el.style.border = sel ? '1px solid var(--color-marca)' : '0.5px solid var(--color-border-tertiary)'
    el.style.background = sel ? '#e6f1fb' : '#fff'
  })

  const det = document.getElementById('ficha-historial-detalle')
  det.style.display = 'block'; det.style.alignItems = ''; det.style.justifyContent = ''; det.style.textAlign = ''
  det.innerHTML = '<p class="vacio">Cargando...</p>'

  const { data: p } = await db.from('pedidos').select('*').eq('id', id).single()
  if (!p) { det.innerHTML = '<p class="vacio">No se pudo cargar el pedido</p>'; return }

  const [{ data: items }, { data: docs }, { data: cobros }] = await Promise.all([
    db.from('pedido_items').select('cantidad, subtotal, productos(descripcion)').eq('pedido_id', id),
    db.from('documentos_pedido').select('tipo, archivo_url, nota').eq('pedido_id', id),
    db.from('cobros').select('medio_pago, monto, created_at').eq('pedido_id', id).order('created_at')
  ])

  const etapaBadge = { pendiente_aprobacion:['Pendiente','#faeeda','#633806'], confirmado:['Confirmado','#e6f1fb','#0c447c'], facturado:['Facturado','#e6f1fb','#0c447c'], enviado:['En camino','#e6f1fb','#0c447c'], recibido:['Entregado','#e6f6ee','#0f6b4d'], cobrado:['Cobrado','#e6f6ee','#0f6b4d'] }
  const badge = etapaBadge[p.etapa] || ['—','#f3f4f6','#555']
  const cobrado = (cobros||[]).reduce((s,c)=>s+Number(c.monto),0)
  const eventos = _histHistCache[id] || []

  det.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;padding-bottom:10px;border-bottom:0.5px solid var(--color-border-tertiary)">
      <div style="font-size:15px;font-weight:600;color:var(--color-marca-oscuro)">Pedido #${p.numero}</div>
      <span style="background:${badge[1]};color:${badge[2]};font-size:10px;padding:2px 8px;border-radius:6px;font-weight:600">${badge[0]}</span>
    </div>

    <div class="form-seccion">RESUMEN</div>
    <div class="ficha-fila"><span>Fecha</span><span>${formatFecha(p.fecha_pedido || p.created_at)}</span></div>
    <div class="ficha-fila"><span>Total</span><span><b>$${Number(p.total).toLocaleString('es-AR')}</b></span></div>
    <div class="ficha-fila"><span>Cobrado</span><span style="color:#0f6b4d"><b>$${cobrado.toLocaleString('es-AR')}</b></span></div>
    ${Number(p.total)-cobrado > 0 ? `<div class="ficha-fila"><span>Pendiente</span><span style="color:#c0392b"><b>$${(Number(p.total)-cobrado).toLocaleString('es-AR')}</b></span></div>` : ''}

    <div class="form-seccion">PRODUCTOS</div>
    ${(items||[]).length > 0 ? items.map(it => `
      <div class="ficha-fila"><span>${it.productos?.descripcion||'-'} · ${Number(it.cantidad)}</span><span>$${Number(it.subtotal).toLocaleString('es-AR')}</span></div>`).join('') : '<p class="vacio">Sin productos</p>'}

    <div class="form-seccion">ADJUNTOS</div>
    ${(docs||[]).length > 0 ? docs.map(d => `
      <a href="${d.archivo_url}" target="_blank" style="display:flex;align-items:center;gap:8px;font-size:12px;color:var(--color-marca);padding:6px 0;text-decoration:none"><i class="ti ti-file-text"></i> ${labelTipoDoc ? labelTipoDoc(d.tipo) : d.tipo}${d.nota?' — '+d.nota:''} <span style="color:var(--color-text-tertiary)">(ver)</span></a>`).join('') : '<p class="vacio">Sin documentos subidos</p>'}

    <div class="form-seccion">COBROS</div>
    ${(cobros||[]).length > 0 ? cobros.map(c => `
      <div class="ficha-fila"><span>${labelMedio ? labelMedio(c.medio_pago) : c.medio_pago} · ${formatFecha(c.created_at)}</span><span>$${Number(c.monto).toLocaleString('es-AR')}</span></div>`).join('') : '<p class="vacio">Sin cobros registrados</p>'}

    <div class="form-seccion">LÍNEA DE TIEMPO</div>
    ${eventos.length > 0 ? eventos.map(h => `
      <div style="display:flex;gap:8px;padding:4px 0;font-size:12px">
        <div class="historial-icono" style="font-size:14px;margin-top:1px">${iconAccion(h.accion)}</div>
        <div><span style="color:var(--color-text-primary)">${h.detalle || h.accion}</span> <span style="color:var(--color-text-tertiary)">— ${h.perfiles?.nombre_completo || 'Sistema'}, ${formatFechaHora(h.created_at)}</span></div>
      </div>`).join('') : '<p class="vacio">Sin eventos</p>'}

    <button onclick="abrirPedidoDesdeCliente('${p.id}')" style="width:100%;margin-top:14px;background:var(--color-marca);color:#fff;border:none;border-radius:8px;padding:10px;font-size:13px;font-weight:600;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px"><i class="ti ti-external-link" aria-hidden="true"></i> Ir al pedido completo</button>`
}
function editarClienteActual() { if (clienteEditandoId) abrirFormCliente(clienteEditandoId) }
async function abrirFormCliente(id = null) {
  mostrarVistaClientes('form')
  await cargarProvincias()
  clienteEditandoId = id
  if (id) {
    document.getElementById('titulo-form-cliente').textContent = 'Editar Cliente'
    const { data: c } = await db.from('clientes').select('*').eq('id', id).single()
    if (!c) return
    document.getElementById('f-razon-social').value   = c.razon_social || ''
    document.getElementById('f-cuit').value           = c.cuit || ''
    document.getElementById('f-telefono').value       = c.telefono || ''
    document.getElementById('f-email').value          = c.email || ''
    document.getElementById('f-direccion').value      = c.direccion || ''
    document.getElementById('f-condicion-iva').value  = c.condicion_iva || 'responsable_inscripto'
    document.getElementById('f-condicion-factura').value = c.condicion_factura || 'todo_factura'
    document.getElementById('f-pct-remito').value     = c.pct_remito || 50
    document.getElementById('f-pct-factura').value    = c.pct_factura || 50
    document.getElementById('f-alicuota-iva').value   = c.alicuota_iva || 21
    document.getElementById('f-descuento').value      = c.descuento_pct || 0
    document.getElementById('f-bonificacion').value   = c.bonificacion_pct || 0
    document.getElementById('f-dias-vencimiento').value = c.dias_vencimiento || 7
    document.getElementById('f-dias-venc-factura').value = c.dias_venc_factura ?? c.dias_vencimiento ?? 7
    document.getElementById('f-dias-venc-remito').value  = c.dias_venc_remito ?? c.dias_vencimiento ?? 7
    document.getElementById('f-pago-efectivo').checked      = c.pago_efectivo || false
    document.getElementById('f-pago-cheque').checked        = c.pago_cheque || false
    document.getElementById('f-pago-transferencia').checked = c.pago_transferencia || false
    document.getElementById('f-observaciones').value  = c.observaciones || ''
    toggleMixto()
    if (c.provincia) {
      document.getElementById('f-provincia').value = c.provincia
      await cargarLocalidades()
      document.getElementById('f-localidad').value = c.localidad || ''
    }
  } else {
    document.getElementById('titulo-form-cliente').textContent = 'Nuevo Cliente'
    ;['f-razon-social','f-cuit','f-telefono','f-email','f-direccion','f-observaciones'].forEach(id => document.getElementById(id).value = '')
    document.getElementById('f-condicion-iva').value = 'responsable_inscripto'
    document.getElementById('f-condicion-factura').value = 'todo_factura'
    document.getElementById('f-pct-remito').value = 50
    document.getElementById('f-pct-factura').value = 50
    document.getElementById('f-alicuota-iva').value = 21
    document.getElementById('f-descuento').value = 0
    document.getElementById('f-bonificacion').value = 0
    document.getElementById('f-dias-vencimiento').value = 7
    document.getElementById('f-dias-venc-factura').value = 7
    document.getElementById('f-dias-venc-remito').value = 7
    document.getElementById('f-pago-efectivo').checked = false
    document.getElementById('f-pago-cheque').checked   = false
    document.getElementById('f-pago-transferencia').checked = false
    toggleMixto()
  }

  // Si es vendedor EDITANDO un cliente existente, bloquear campos sensibles
  const rol = await cargarRolUsuario()
  const camposSensibles = ['f-razon-social','f-cuit','f-condicion-iva','f-condicion-factura',
    'f-pct-remito','f-pct-factura','f-alicuota-iva','f-descuento','f-bonificacion','f-dias-vencimiento']
  if (rol === 'vendedor' && id) {
    // editando: bloquear sensibles, permitir contacto/dirección
    camposSensibles.forEach(cid => {
      const el = document.getElementById(cid)
      if (el) { el.disabled = true; el.style.opacity = '0.6'; el.style.cursor = 'not-allowed' }
    })
    const aviso = document.getElementById('aviso-campos-bloqueados')
    if (aviso) aviso.style.display = 'block'
  } else {
    // crear nuevo o admin: todos habilitados
    camposSensibles.forEach(cid => {
      const el = document.getElementById(cid)
      if (el) { el.disabled = false; el.style.opacity = '1'; el.style.cursor = '' }
    })
    const aviso = document.getElementById('aviso-campos-bloqueados')
    if (aviso) aviso.style.display = 'none'
  }
}
async function guardarCliente() {
  const razonSocial = document.getElementById('f-razon-social').value.trim()
  if (!razonSocial) { document.getElementById('form-error').textContent = 'La razón social es obligatoria'; document.getElementById('form-error').style.display = 'block'; return }
  document.getElementById('form-error').style.display = 'none'
  const datos = {
    razon_social: razonSocial,
    cuit: document.getElementById('f-cuit').value.trim() || null,
    telefono: document.getElementById('f-telefono').value.trim() || null,
    email: document.getElementById('f-email').value.trim() || null,
    direccion: document.getElementById('f-direccion').value.trim() || null,
    provincia: document.getElementById('f-provincia').value || null,
    localidad: document.getElementById('f-localidad').value || null,
    condicion_iva: document.getElementById('f-condicion-iva').value,
    condicion_factura: document.getElementById('f-condicion-factura').value,
    pct_remito: parseInt(document.getElementById('f-pct-remito').value) || 50,
    pct_factura: parseInt(document.getElementById('f-pct-factura').value) || 50,
    alicuota_iva: parseFloat(document.getElementById('f-alicuota-iva').value) || 21,
    descuento_pct: parseFloat(document.getElementById('f-descuento').value) || 0,
    bonificacion_pct: parseFloat(document.getElementById('f-bonificacion').value) || 0,
    dias_venc_factura: parseInt(document.getElementById('f-dias-venc-factura').value) || 0,
    dias_venc_remito: parseInt(document.getElementById('f-dias-venc-remito').value) || 0,
    dias_vencimiento: parseInt(document.getElementById('f-dias-venc-remito').value) || 7,
    pago_efectivo: document.getElementById('f-pago-efectivo').checked,
    pago_cheque: document.getElementById('f-pago-cheque').checked,
    pago_transferencia: document.getElementById('f-pago-transferencia').checked,
    observaciones: document.getElementById('f-observaciones').value.trim() || null,
  }
  let error
  if (clienteEditandoId) {
    // Si es vendedor, no pisar campos sensibles (solo actualizar contacto/dirección)
    const rolG = await cargarRolUsuario()
    let datosUpdate = datos
    if (rolG === 'vendedor') {
      datosUpdate = {
        telefono: datos.telefono,
        email: datos.email,
        direccion: datos.direccion,
        provincia: datos.provincia,
        localidad: datos.localidad,
        observaciones: datos.observaciones
      }
    }
    const res = await db.from('clientes').update(datosUpdate).eq('id', clienteEditandoId)
    error = res.error
  } else {
    // Si estamos activando un usuario, usar el vendedor elegido; sino el actual
    if (_activandoUsuario) {
      datos.vendedor_id = _activandoUsuario.vendedorId || null
    } else {
      datos.vendedor_id = usuarioActual.id
    }
    datos.codigo = 'CLI-' + Date.now()
    const res = await db.from('clientes').insert(datos).select().single()
    error = res.error

    // Si era para activar un usuario: vincular la ficha nueva y activar el acceso
    if (!error && _activandoUsuario && res.data) {
      const { error: errPerfil } = await db.from('perfiles').update({
        rol: 'cliente',
        activo: true,
        cliente_id: res.data.id
      }).eq('id', _activandoUsuario.userId)
      if (errPerfil) {
        document.getElementById('form-error').textContent = 'Cliente creado pero error al activar acceso: ' + errPerfil.message
        document.getElementById('form-error').style.display = 'block'
        return
      }
      _activandoUsuario = null
      await cargarUsuarios()
      mostrarSeccion('usuarios')
      avisar('✅ Cliente creado y acceso activado correctamente')
      return
    }
  }
  if (error) { document.getElementById('form-error').textContent = 'Error: ' + error.message; document.getElementById('form-error').style.display = 'block'; return }
  await cargarClientes()
  avisar('✅ Cliente guardado correctamente')
}
function volverAClientes() { _activandoUsuario = null; cargarClientes() }
function mostrarVistaClientes(vista) {
  document.getElementById('vista-lista-clientes').style.display = vista === 'lista' ? 'block' : 'none'
  document.getElementById('vista-ficha-cliente').style.display  = vista === 'ficha' ? 'block' : 'none'
  document.getElementById('vista-form-cliente').style.display   = vista === 'form'  ? 'block' : 'none'
}
function toggleMixto() {
  document.getElementById('campo-mixto').style.display =
    document.getElementById('f-condicion-factura').value === 'mixto' ? 'block' : 'none'
}
function sincronizarPct(origen) {
  const val = parseInt(document.getElementById('f-pct-' + origen).value) || 0
  document.getElementById('f-pct-' + (origen === 'remito' ? 'factura' : 'remito')).value = 100 - val
}
async function cargarProvincias() {
  const select = document.getElementById('f-provincia')
  if (select.options.length > 1) return
  try {
    const res  = await fetch('https://apis.datos.gob.ar/georef/api/provincias?orden=nombre&max=100')
    const data = await res.json()
    data.provincias.forEach(p => { const o = document.createElement('option'); o.value = p.nombre; o.textContent = p.nombre; select.appendChild(o) })
  } catch(e) { console.error(e) }
}
async function cargarLocalidades() {
  const provincia = document.getElementById('f-provincia').value
  const select    = document.getElementById('f-localidad')
  select.innerHTML = '<option value="">Cargando...</option>'
  if (!provincia) { select.innerHTML = '<option value="">Primero seleccioná una provincia...</option>'; return }
  try {
    const res  = await fetch(`https://apis.datos.gob.ar/georef/api/municipios?provincia=${encodeURIComponent(provincia)}&orden=nombre&max=500`)
    const data = await res.json()
    select.innerHTML = '<option value="">Seleccioná una localidad...</option>'
    data.municipios.forEach(m => { const o = document.createElement('option'); o.value = m.nombre; o.textContent = m.nombre; select.appendChild(o) })
  } catch(e) { select.innerHTML = '<option value="">Error al cargar</option>' }
}

// ── PRODUCTOS ────────────────────────────────────
async function cargarProductos() {
  const { data: productos } = await db.from('productos').select('id, codigo, descripcion, precio_1, unidad, activo').order('descripcion')
  const html = productos && productos.length > 0
    ? `<table class="tabla"><thead><tr><th>Código</th><th>Descripción</th><th>Precio</th><th>Unidad</th><th>Estado</th></tr></thead><tbody>
      ${productos.map(p => `<tr><td>${p.codigo}</td><td><b>${p.descripcion}</b></td><td>$${Number(p.precio_1).toLocaleString('es-AR')}</td><td>${p.unidad}</td>
      <td><span class="badge ${p.activo ? 'badge-verde' : 'badge-rojo'}">${p.activo ? 'Activo' : 'Inactivo'}</span></td></tr>`).join('')}</tbody></table>`
    : '<p class="vacio">No hay productos cargados</p>'
  document.getElementById('lista-productos').innerHTML = html
}

// ── STUBS ────────────────────────────────────────
function nuevoEnvio()    { avisar('🚧 Próximamente') }
function nuevoProducto() { avisar('🚧 Próximamente') }

// ── HELPERS ──────────────────────────────────────
function formatFecha(f) { if (!f) return '-'; return new Date(f).toLocaleDateString('es-AR') }
function formatFechaHora(f) { if (!f) return '-'; return new Date(f).toLocaleString('es-AR', { dateStyle:'short', timeStyle:'short' }) }

// Arma el número correcto de WhatsApp para Argentina (formato 549 + área + número)
function waLink(telefono) {
  if (!telefono) return null
  let n = String(telefono).replace(/\D/g, '')   // solo dígitos
  if (!n) return null
  // Quitar código de país (54) si viene
  if (n.startsWith('54')) n = n.slice(2)
  // Quitar el 9 de celular si viene justo después del país (54 9 ...)
  if (n.startsWith('9')) n = n.slice(1)
  // Quitar 0 inicial (código de área con 0)
  if (n.startsWith('0')) n = n.slice(1)
  // Quitar el 15 del celular local (ej: 341 15 1234567 → 341 1234567)
  n = n.replace(/^(\d{2,4})15(\d{6,8})$/, '$1$2')
  // Si quedó muy corto, no es válido
  if (n.length < 8) return null
  // WhatsApp Argentina: 54 + 9 + área + número
  return `https://wa.me/549${n}`
}
function labelFacturacion(tipo, pctR, pctF) {
  if (tipo === 'todo_remito')  return 'Todo Remito'
  if (tipo === 'todo_factura') return 'Todo Factura'
  if (tipo === 'mixto')        return `Mixto (${pctR}% Remito / ${pctF}% Factura)`
  return '-'
}
function labelTipoDoc(t) {
  const l = { remito:'Remito', factura_a:'Factura A', factura_b:'Factura B', factura_c:'Factura C' }
  return l[t] || t
}
function labelMedio(m) {
  const l = { efectivo:'Efectivo', transferencia:'Transferencia', cheque:'Cheque', echeq:'Echeq' }
  return l[m] || m
}
function iconMedio(m) {
  const i = { efectivo:'<i class="ti ti-cash" aria-hidden="true"></i>', transferencia:'<i class="ti ti-building-bank" aria-hidden="true"></i>', cheque:'<i class="ti ti-receipt" aria-hidden="true"></i>', echeq:'<i class="ti ti-device-mobile" aria-hidden="true"></i>' }
  return i[m] || '<i class="ti ti-coin" aria-hidden="true"></i>'
}
function iconAccion(a) {
  const i = { pedido_creado:'📦', documento_subido:'📄', cobro_registrado:'💰', cobro_eliminado:'🗑️', estado_cambiado:'🔄', pedido_cerrado:'✅', recepcion_ok:'✅', recepcion_problema:'⚠️' }
  return i[a] || '•'
}
function renderDiferencias(d) {
  if (!d) return ''
  if (d.mensaje) return `<p>${d.mensaje}</p>`
  return '<p>Ver diferencias en detalle</p>'
}
function badgeVerificacion(v) {
  const c = { pendiente:'badge-gris', ok:'badge-verde', con_diferencias:'badge-amarillo', error:'badge-rojo' }
  const l = { pendiente:'<i class="ti ti-hourglass" aria-hidden="true"></i> Pendiente', ok:'<i class="ti ti-circle-check" aria-hidden="true"></i> Verificado', con_diferencias:'<i class="ti ti-alert-triangle" aria-hidden="true"></i> Con diferencias', error:'<i class="ti ti-circle-x" aria-hidden="true"></i> Error' }
  return `<span class="badge ${c[v]||'badge-gris'}">${l[v]||v}</span>`
}
function badgeEtapa(e) {
  // Progreso: pedido=gris(empieza), facturado/enviado/recibido=amarillo(en curso), cobrado=verde(hecho)
  const c = { pedido:'badge-gris', facturado:'badge-amarillo', enviado:'badge-amarillo', recibido:'badge-amarillo', cobrado:'badge-verde', documentado:'badge-amarillo', cerrado:'badge-verde' }
  const l = { pedido:'Pedido', facturado:'Facturado', enviado:'Enviado', recibido:'Recibido', cobrado:'Cobrado', documentado:'Facturado', cerrado:'Cobrado' }
  return `<span class="badge ${c[e]||'badge-gris'}">${l[e]||e}</span>`
}
function badgeEstado(e) {
  const c = { borrador:'badge-gris', confirmado:'badge-azul', en_camino:'badge-amarillo', entregado:'badge-verde', cancelado:'badge-rojo' }
  return `<span class="badge ${c[e]||'badge-gris'}">${e}</span>`
}
function badgeCobro(e) {
  const c = { pendiente:'badge-amarillo', parcial:'badge-amarillo', cobrado:'badge-verde',
              cobrado_efectivo:'badge-verde', cobrado_transferencia:'badge-verde', cobrado_cheque:'badge-verde', cobrado_tarjeta:'badge-verde', incobrable:'badge-rojo' }
  const l = { pendiente:'Pendiente', parcial:'Cobro parcial', cobrado:'Cobrado',
              cobrado_efectivo:'Cobrado', cobrado_transferencia:'Cobrado', cobrado_cheque:'Cobrado', cobrado_tarjeta:'Cobrado', incobrable:'Incobrable' }
  if (!e) return `<span class="badge badge-amarillo">Pendiente</span>`
  return `<span class="badge ${c[e]||'badge-gris'}">${l[e]||e}</span>`
}
function badgeEnvio(e) {
  const c = { preparando:'badge-gris', en_camino:'badge-amarillo', entregado:'badge-verde' }
  const l = { preparando:'Preparando', en_camino:'En camino', entregado:'Entregado' }
  return `<span class="badge ${c[e]||'badge-gris'}">${l[e]||e}</span>`
}
// ================================================
// AGREGAR AL FINAL DE app.js
// Funciones de Productos y Lista de Precios
// ================================================

// ── PRODUCTOS ────────────────────────────────────
let rolUsuarioActual = null
let clienteIdUsuario = null   // cliente_id del usuario si es un cliente

async function cargarRolUsuario() {
  if (rolUsuarioActual) return rolUsuarioActual
  const { data } = await db.from('perfiles').select('rol, cliente_id').eq('id', usuarioActual.id).single()
  rolUsuarioActual = data?.rol || 'vendedor'
  clienteIdUsuario = data?.cliente_id || null
  return rolUsuarioActual
}

// Devuelve el cliente_id si el usuario es cliente, sino null (admin/vendedor ven todo)
async function getClienteIdFiltro() {
  await cargarRolUsuario()
  return rolUsuarioActual === 'cliente' ? clienteIdUsuario : null
}

async function cargarProductos() {
  mostrarVistaProductos('catalogo')
  const rol = await cargarRolUsuario()
  const btnActualizar = document.getElementById('btn-actualizar-precios')
  if (btnActualizar) btnActualizar.style.display = (rol === 'admin' || rol === 'empresa') ? 'block' : 'none'

  const { data: productos } = await db.from('productos')
    .select('*, categorias(nombre, orden)')
    .order('descripcion')

  if (!productos || productos.length === 0) {
    document.getElementById('lista-productos').innerHTML = '<p class="vacio">No hay productos cargados</p>'
    return
  }

  // Agrupar por categoría manteniendo orden
  const porCategoria = {}
  productos.forEach(p => {
    const cat = p.categorias?.nombre || 'Sin categoría'
    if (!porCategoria[cat]) porCategoria[cat] = []
    porCategoria[cat].push(p)
  })

  let html = ''
  Object.entries(porCategoria).forEach(([cat, prods]) => {
    html += `<div class="categoria-grupo">
      <div class="categoria-titulo">${cat}</div>
      <table class="tabla">
        <thead>
          <tr>
            <th>Descripción</th>
            <th>Precio unitario</th>
            <th>Precio por caja</th>
            <th>Últ. actualización</th>
          </tr>
        </thead>
        <tbody>
          ${prods.map(p => {
            const esPorKg   = p.tipo_precio === 'por_kg'
            const tieneCaja = p.unidades_por_caja > 1 || esPorKg

            const precioUnidad = esPorKg
              ? `$${Number(p.precio_por_kg).toLocaleString('es-AR')}<small> /kg</small>`
              : p.precio_1 > 0
                ? `$${Number(p.precio_1).toLocaleString('es-AR')}<small> /${p.unidad}</small>`
                : '<span class="precio-sin-definir">Sin precio</span>'

            const precioCaja = tieneCaja && p.precio_caja > 0
              ? `$${Number(p.precio_caja).toLocaleString('es-AR')}<small> /caja</small>`
              : esPorKg
                ? `$${Number(p.precio_1).toLocaleString('es-AR')}<small> /caja</small>`
                : '-'

            return `<tr>
              <td>
                <b>${p.descripcion}</b>
                ${esPorKg ? `<br><small class="desc-detalle">Caja ${p.kg_por_unidad}kg</small>` : ''}
                ${!esPorKg && p.unidades_por_caja > 1 ? `<br><small class="desc-detalle">${p.unidades_por_caja} ${p.unidad}s por caja</small>` : ''}
              </td>
              <td class="precio-col">${precioUnidad}</td>
              <td class="precio-col">${precioCaja}</td>
              <td>${p.fecha_ultimo_precio ? formatFecha(p.fecha_ultimo_precio) : '-'}</td>
            </tr>`
          }).join('')}
        </tbody>
      </table>
    </div>`
  })

  document.getElementById('lista-productos').innerHTML = html
}

function mostrarVistaProductos(vista) {
  document.getElementById('vista-catalogo-productos').style.display   = vista === 'catalogo'  ? 'block' : 'none'
  document.getElementById('vista-actualizar-precios').style.display   = vista === 'actualizar'? 'block' : 'none'
  document.getElementById('vista-historial-precios').style.display    = vista === 'historial' ? 'block' : 'none'

  if (vista === 'actualizar') cargarTablaActualizarPrecios()
  if (vista === 'historial')  cargarHistorialPrecios()
}

async function cargarTablaActualizarPrecios() {
  // Setear fecha de hoy por defecto
  const hoy = new Date().toISOString().split('T')[0]
  document.getElementById('precio-fecha-vigencia').value = hoy

  // Preview foto
  document.getElementById('precio-foto-lista').onchange = function() {
    const file = this.files[0]
    if (file && file.type.startsWith('image/')) {
      const reader = new FileReader()
      reader.onload = e => {
        document.getElementById('precio-foto-img').src = e.target.result
        document.getElementById('precio-foto-preview').style.display = 'block'
      }
      reader.readAsDataURL(file)
    }
  }

  const { data: categorias } = await db.from('categorias').select('id, nombre').order('orden')
  const { data: productos }  = await db.from('productos').select('*').order('descripcion')

  if (!productos) return

  // Agrupar por categoría
  const porCategoria = {}
  categorias?.forEach(c => { porCategoria[c.id] = { nombre: c.nombre, productos: [] } })
  productos.forEach(p => {
    if (porCategoria[p.categoria_id]) porCategoria[p.categoria_id].productos.push(p)
  })

  let html = ''
  Object.values(porCategoria).forEach(cat => {
    if (cat.productos.length === 0) return
    html += `<div class="categoria-grupo">
      <div class="categoria-titulo">${cat.nombre}</div>
      <table class="tabla-precios">
        <thead><tr><th>Producto</th><th>Precio actual</th><th>Precio nuevo</th></tr></thead>
        <tbody>
          ${cat.productos.map(p => {
            const tipo = p.tipo_precio || 'por_unidad'
            // Precio base editable según tipo
            let precioBase = 0, sufijo = '', ayuda = ''
            if (tipo === 'por_kg') {
              precioBase = Number(p.precio_por_kg) || 0
              sufijo = '/kg'
              ayuda = `Caja ${p.kg_por_caja || p.kg_por_unidad}kg → la caja se cobra kg × precio`
            } else if (tipo === 'por_unidad_caja') {
              precioBase = Number(p.precio_1) || 0
              sufijo = `/${p.unidad === 'caja' ? 'pote' : p.unidad}`
              ayuda = `${p.unidades_por_caja} por caja → la caja se cobra unidades × precio`
            } else {
              precioBase = Number(p.precio_1) || 0
              sufijo = `/${p.unidad}`
              ayuda = ''
            }
            return `<tr>
            <td>
              <b>${p.descripcion}</b><br>
              <small style="color:#888">${ayuda}</small>
            </td>
            <td class="precio-actual-col">
              ${precioBase > 0 ? '$' + precioBase.toLocaleString('es-AR') + '<small>' + sufijo + '</small>' : '<span class="precio-sin-definir">Sin precio</span>'}
            </td>
            <td>
              <div class="input-con-sufijo">
                <span>$</span>
                <input type="number"
                  class="input-precio-nuevo"
                  data-producto-id="${p.id}"
                  data-precio-actual="${precioBase}"
                  data-tipo="${tipo}"
                  data-kgcaja="${p.kg_por_caja || 0}"
                  data-uxc="${p.unidades_por_caja || 1}"
                  placeholder="${precioBase > 0 ? precioBase.toLocaleString('es-AR') : '0'}"
                  min="0" step="0.01">
                <span style="font-size:11px;color:#888;margin-left:2px">${sufijo}</span>
              </div>
            </td>
          </tr>`}).join('')}
        </tbody>
      </table>
    </div>`
  })

  document.getElementById('tabla-actualizar-precios').innerHTML = html
}

async function guardarNuevosPrecios() {
  const fechaVigencia = document.getElementById('precio-fecha-vigencia').value
  if (!fechaVigencia) {
    document.getElementById('precio-error').textContent = 'Ingresá la fecha de vigencia'
    document.getElementById('precio-error').style.display = 'block'
    return
  }
  document.getElementById('precio-error').style.display = 'none'

  // Recolectar precios que cambiaron
  const inputs = document.querySelectorAll('.input-precio-nuevo')
  const cambios = []
  inputs.forEach(input => {
    const nuevo = parseFloat(input.value)
    const actual = parseFloat(input.dataset.precioActual)
    if (nuevo && nuevo > 0 && nuevo !== actual) {
      cambios.push({
        id:       input.dataset.productoId,
        anterior: actual,
        nuevo:    nuevo,
        tipo:     input.dataset.tipo,
        kgcaja:   parseFloat(input.dataset.kgcaja) || 0,
        uxc:      parseFloat(input.dataset.uxc) || 1
      })
    }
  })

  if (cambios.length === 0) {
    avisar('No ingresaste ningún precio nuevo.')
    return
  }

  // Subir foto de referencia si hay
  let fotoUrl = null
  const fotoFile = document.getElementById('precio-foto-lista').files[0]
  if (fotoFile) {
    const ext  = fotoFile.name.split('.').pop()
    const path = `listas/lista_${fechaVigencia}_${Date.now()}.${ext}`
    const { error: upErr } = await db.storage.from('documentos').upload(path, fotoFile, { upsert: true })
    if (!upErr) {
      const { data: urlData } = db.storage.from('documentos').getPublicUrl(path)
      fotoUrl = urlData.publicUrl
    }
  }

  // Actualizar cada producto que cambió, según su tipo de precio
  let actualizados = 0
  for (const c of cambios) {
    let update = { fecha_ultimo_precio: fechaVigencia }

    if (c.tipo === 'por_kg') {
      // Manteca: el precio base es por kg. Recalcular precio de la caja
      update.precio_anterior = c.anterior
      update.precio_por_kg   = c.nuevo
      update.precio_1        = c.nuevo * c.kgcaja   // precio de la caja
      update.precio_caja     = c.nuevo * c.kgcaja
    } else if (c.tipo === 'por_unidad_caja') {
      // Crema en caja: precio base por pote. Recalcular precio de la caja
      update.precio_anterior = c.anterior
      update.precio_1        = c.nuevo              // precio por pote
      update.precio_caja     = c.nuevo * c.uxc      // precio de la caja
    } else {
      // Suelto: precio directo
      update.precio_anterior = c.anterior
      update.precio_1        = c.nuevo
    }

    const { error } = await db.from('productos').update(update).eq('id', c.id)
    if (!error) actualizados++
  }

  // Guardar en historial
  await db.from('historial_listas_precio').insert({
    fecha_vigencia:         fechaVigencia,
    imagen_url:             fotoUrl,
    subido_por:             usuarioActual.id,
    precios_confirmados:    cambios,
    confirmado:             true,
    productos_actualizados: actualizados
  })

  avisar(`✅ Lista actualizada correctamente.\n${actualizados} precios actualizados.`)
  mostrarVistaProductos('catalogo')
  cargarProductos()
}

async function cargarHistorialPrecios() {
  const { data: historial } = await db.from('historial_listas_precio')
    .select('*, perfiles(nombre_completo)')
    .order('created_at', { ascending: false })

  const el = document.getElementById('lista-historial-precios')
  if (!historial || historial.length === 0) {
    el.innerHTML = '<p class="vacio">No hay listas de precios registradas</p>'
    return
  }

  el.innerHTML = historial.map(h => `
    <div class="historial-lista-item">
      <div class="historial-lista-info">
        <div class="historial-lista-fecha"><i class="ti ti-calendar" aria-hidden="true"></i> Vigente desde: <b>${formatFecha(h.fecha_vigencia)}</b></div>
        <div class="historial-lista-detalle">
          ${h.productos_actualizados} precios actualizados •
          Subido por ${h.perfiles?.nombre_completo || '-'} •
          ${formatFechaHora(h.created_at)}
        </div>
        ${h.precios_confirmados ? `
        <div class="historial-lista-cambios">
          ${h.precios_confirmados.slice(0,3).map(c =>
            `<span class="cambio-badge">$${Number(c.anterior).toLocaleString('es-AR')} → $${Number(c.nuevo).toLocaleString('es-AR')}</span>`
          ).join('')}
          ${h.precios_confirmados.length > 3 ? `<span class="cambio-badge">+${h.precios_confirmados.length - 3} más</span>` : ''}
        </div>` : ''}
      </div>
      ${h.imagen_url ? `<a href="${h.imagen_url}" target="_blank" class="btn-ver"><i class="ti ti-camera" aria-hidden="true"></i> Ver lista</a>` : ''}
    </div>`).join('')
}

// ── ACTUALIZAR ETAPA ─────────────────────────────
async function actualizarEtapaPedido(pedidoId, pedido) {
  if (pedido.etapa === 'cobrado') return

  const [{ data: docs }, { data: cobrosData }] = await Promise.all([
    db.from('documentos_pedido').select('id').eq('pedido_id', pedidoId),
    db.from('cobros').select('monto').eq('pedido_id', pedidoId)
  ])

  const totalCobrado   = cobrosData?.reduce((s, c) => s + Number(c.monto), 0) || 0
  const pagadoCompleto = Number(pedido.total) > 0 && Math.abs(totalCobrado - Number(pedido.total)) <= 1
  const tieneDocumentos = docs && docs.length > 0
  const etapaActual = pedido.etapa || 'pedido'

  let etapaReal = etapaActual
  if (tieneDocumentos && etapaActual === 'pedido') etapaReal = 'facturado'
  if (pagadoCompleto && ['pedido','facturado','enviado','recibido'].includes(etapaActual)) etapaReal = 'cobrado'

  actualizarBarraProgreso(etapaReal)

  if (etapaReal !== etapaActual) {
    await db.from('pedidos').update({ etapa: etapaReal, monto_cobrado: totalCobrado }).eq('id', pedidoId)
  }
}

function actualizarBarraProgreso(etapa) {
  const etapas = ['pedido', 'facturado', 'enviado', 'recibido', 'cobrado']
  const mapa   = { documentado: 'facturado', cerrado: 'cobrado' }
  const e      = mapa[etapa] || etapa
  const idx    = etapas.indexOf(e)
  etapas.forEach((et, i) => {
    const el = document.getElementById('prog-' + et)
    if (!el) return
    const c = el.querySelector('.progreso-circulo')
    // hecho (verde) si ya pasó, en-curso (amarillo) si es el actual, falta (gris) si no llegó
    let estado = 'pendiente'
    if (i < idx) estado = 'hecho'
    else if (i === idx) estado = 'actual'
    el.className = 'progreso-paso prog-' + estado
    if (c) {
      c.className = 'progreso-circulo prog-circ-' + estado
      c.textContent = (estado === 'hecho') ? '✓' : (i + 1)
    }
  })
}

async function cerrarPedido(pedidoId) {
  const ok = await confirmar('¿Cerrar este pedido definitivamente?', 'Cerrar pedido')
  if (!ok) return
  await db.from('pedidos').update({ etapa: 'cobrado' }).eq('id', pedidoId)
  await registrarHistorial(pedidoId, 'pedido_cerrado', 'Pedido cerrado manualmente')
  await abrirPedido(pedidoId)
}

async function cancelarPedido(pedidoId) {
  const _ok = await confirmar('¿Cancelar este pedido?', 'Cancelar pedido')
  if (!_ok) return
  await db.from('pedidos').update({ estado: 'cancelado', etapa: 'pedido' }).eq('id', pedidoId)
  await registrarHistorial(pedidoId, 'estado_cambiado', 'Pedido cancelado')
  volverAPedidos()
}

async function eliminarPedido(pedidoId) {
  const _ok = await confirmar('¿Eliminar este pedido definitivamente?', 'Eliminar')
  if (!_ok) return
  await db.from('pedido_items').delete().eq('pedido_id', pedidoId)
  await db.from('historial_pedido').delete().eq('pedido_id', pedidoId)
  await db.from('documentos_pedido').delete().eq('pedido_id', pedidoId)
  await db.from('cobros').delete().eq('pedido_id', pedidoId)
  await db.from('notificaciones_admin').delete().eq('pedido_id', pedidoId)
  await db.from('pedidos').delete().eq('id', pedidoId)
  volverAPedidos()
}

async function abrirPedido(id) {
  pedidoActualId = id
  mostrarVistaPedidos('detalle')

  const { data: p } = await db.from('pedidos')
    .select('*, clientes(*)')
    .eq('id', id).single()
  if (!p) return

  document.getElementById('titulo-pedido').textContent = 'Pedido #' + p.numero

  // Barra de progreso inicial
  actualizarBarraProgreso(p.etapa || 'pedido')

  // Alerta vencimiento
  const alertaEl = document.getElementById('alerta-vencimiento-pedido')
  if (p.alerta_vencimiento) {
    alertaEl.style.display = 'block'
    document.getElementById('texto-alerta-vencimiento').textContent =
      'Este pedido vence el ' + formatFecha(p.fecha_vencimiento_cobro) + '. ¡Gestionar cobro urgente!'
  } else {
    alertaEl.style.display = 'none'
  }

  // Info del pedido
  const cliente = p.clientes
  document.getElementById('info-pedido').innerHTML = `
    <div class="info-grid">
      <div><span class="info-label">Cliente</span><span class="info-valor">${cliente?.razon_social || '-'}</span></div>
      <div><span class="info-label">Total</span><span class="info-valor total-grande">$${Number(p.total).toLocaleString('es-AR')}</span></div>
      ${(() => {
        const ivaTotal = Number(p.iva_total || 0), ivaRG = Number(p.iva_rg || 0)
        const parteFac = ivaTotal > 0 ? (ivaTotal / 0.21 + ivaTotal + ivaRG) : 0
        const parteRem = Math.max(Number(p.total) - parteFac, 0)
        if (parteFac > 0 && parteRem > 0) {
          return `
      <div><span class="info-label">Parte factura (c/IVA)</span><span class="info-valor">$${Math.round(parteFac).toLocaleString('es-AR')}</span></div>
      <div><span class="info-label">Parte remito</span><span class="info-valor">$${Math.round(parteRem).toLocaleString('es-AR')}</span></div>`
        }
        return ''
      })()}
      <div><span class="info-label">Facturación</span><span class="info-valor">${labelFacturacion(cliente?.condicion_factura, cliente?.pct_remito, cliente?.pct_factura)}</span></div>
      <div><span class="info-label">Vencimiento</span><span class="info-valor">${p.fecha_vencimiento_cobro ? formatFecha(p.fecha_vencimiento_cobro) : 'No definido'}</span></div>
      <div><span class="info-label">Estado cobro</span><span class="info-valor">${badgeCobro(p.estado_cobro)}</span></div>
      <div><span class="info-label">Descuento</span><span class="info-valor">${cliente?.descuento_pct || 0}%</span></div>
      ${cliente?.bonificacion_pct > 0 ? `<div><span class="info-label">Bonificación</span><span class="info-valor">${cliente.bonificacion_pct}% en producto</span></div>` : ''}
    </div>`

  await cargarDocumentosPedido(id)
  await cargarProductosPedido(id)
  await cargarCobrosPedido(id)
  await cargarHistorialPedido(id)
  await actualizarEtapaPedido(id, p)

  // Conectar el botón de PDF de la cabecera de Productos
  const btnPdf = document.getElementById('btn-pdf-pedido')
  if (btnPdf) btnPdf.onclick = () => descargarPDF(id)

  // El cliente NO puede subir documentos/facturas (solo la empresa)
  const rolDoc = await cargarRolUsuario()
  const btnSubirDoc = document.getElementById('btn-subir-documento')
  if (btnSubirDoc) btnSubirDoc.style.display = (rolDoc === 'cliente') ? 'none' : ''

  // Botones de acción
  const rol3 = await cargarRolUsuario()
  const esAdmin3 = rol3 === 'admin' || rol3 === 'empresa'
  const esVendedor3 = rol3 === 'vendedor'
  // Solo admin/empresa/vendedor pueden aprobar — el cliente NO aprueba sus propios pedidos
  const puedeAprobar3 = p.estado === 'pendiente_aprobacion' && (esAdmin3 || esVendedor3)
  const etapaActual3 = p.etapa || 'pedido'

  const botonesEl = document.getElementById('info-pedido')
  if (botonesEl) {
    botonesEl.innerHTML += `
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:16px;padding-top:16px;border-top:1px solid #eee">
      ${puedeAprobar3 ? `
        <button onclick="aprobarPedido('${id}')" class="btn-nuevo"><i class="ti ti-circle-check" aria-hidden="true"></i> Aprobar</button>
        <button onclick="rechazarPedido('${id}')" class="btn-cancelar" style="color:#c00"><i class="ti ti-circle-x" aria-hidden="true"></i> Rechazar</button>
      ` : ''}
      ${etapaActual3 === 'facturado' && (esAdmin3 || esVendedor3) ? `
        <button onclick="marcarEnviado('${id}')" class="btn-enviado">
          <i class="ti ti-truck" aria-hidden="true"></i> Marcar como enviado
        </button>` : ''}

      ${etapaActual3 === 'enviado' && esAdmin3 ? `
        <button onclick="marcarRecibido('${id}')" class="btn-enviado">
          <i class="ti ti-circle-check" aria-hidden="true"></i> Confirmar recepción
        </button>` : ''}

      ${!['cobrado','cancelado'].includes(etapaActual3) && (esAdmin3 || esVendedor3) ? `
        <button onclick="cancelarPedido('${id}')" class="btn-cancelar"><i class="ti ti-ban" aria-hidden="true"></i> Cancelar</button>
      ` : ''}
      ${esAdmin3 ? `
        <button onclick="eliminarPedido('${id}')" class="btn-cancelar" style="color:#c00;border-color:#c00"><i class="ti ti-trash" aria-hidden="true"></i> Eliminar</button>
      ` : ''}
    </div>`
  }
}

function volverAPedidos() {
  pedidoActualId = null
  mostrarVistaPedidos('lista')
  cargarPedidos()
}

async function cargarDocumentosPedido(pedidoId) {
  const { data: docs } = await db.from('documentos_pedido')
    .select('*, perfiles(nombre_completo)')
    .eq('pedido_id', pedidoId).order('created_at', { ascending: false })
  const el = document.getElementById('lista-documentos-pedido')
  if (!docs || docs.length === 0) { el.innerHTML = '<p class="vacio">Sin documentos subidos</p>'; return }
  const venc = await vencimientosPorParte(pedidoId)
  const bannerVenc = (venc.factura || venc.remito) ? `
    <div style="background:var(--color-fondo-secundario);border-radius:10px;padding:10px 12px;margin-bottom:10px;font-size:13px;display:flex;gap:18px;flex-wrap:wrap">
      ${venc.factura ? `<span><i class="ti ti-file-invoice" aria-hidden="true"></i> <b>Vence factura:</b> ${formatFecha(venc.factura)}</span>` : ''}
      ${venc.remito ? `<span><i class="ti ti-truck-delivery" aria-hidden="true"></i> <b>Vence remito:</b> ${formatFecha(venc.remito)}</span>` : ''}
    </div>` : ''
  el.innerHTML = bannerVenc + docs.map(d => `
    <div class="doc-item">
      <div class="doc-info">
        <span class="doc-tipo">${labelTipoDoc(d.tipo)}</span>
        ${badgeVerificacion(d.verificacion)}
        ${d.nota ? `<span class="doc-nota"><i class="ti ti-note" aria-hidden="true"></i> ${d.nota}</span>` : ''}
        <span class="doc-quien">Subido por ${d.perfiles?.nombre_completo || '-'} — ${formatFechaHora(d.created_at)}</span>
      </div>
      <div class="doc-acciones">
        <a href="${d.archivo_url}" target="_blank" class="btn-ver"><i class="ti ti-eye" aria-hidden="true"></i> Ver</a>
        ${(rolUsuarioActual === 'admin' || rolUsuarioActual === 'empresa') ? `<button onclick="borrarDocumentoPedido('${d.id}','${(d.archivo_url||'').replace(/'/g,"\\'")}','${labelTipoDoc(d.tipo)}')" class="btn-ver" style="color:#e24b4a;border:none;background:none;cursor:pointer"><i class="ti ti-trash" aria-hidden="true"></i> Borrar</button>` : ''}
      </div>
    </div>`).join('')
}

async function borrarDocumentoPedido(docId, archivoUrl, tipoLabel) {
  if (!await confirmar(`¿Borrar este comprobante (${tipoLabel})? No se puede deshacer.`, 'Borrar documento')) return
  // Intentar borrar el archivo del storage (si falla, igual borramos el registro)
  try {
    const marca = '/documentos/'
    const i = (archivoUrl || '').indexOf(marca)
    if (i >= 0) {
      const path = archivoUrl.substring(i + marca.length)
      await db.storage.from('documentos').remove([path])
    }
  } catch (e) { /* no bloquea */ }
  const { error } = await db.from('documentos_pedido').delete().eq('id', docId)
  if (error) { avisar('No se pudo borrar el documento'); return }
  await registrarHistorial(pedidoActualId, 'documento_borrado', `Se borró ${tipoLabel}`)
  await cargarDocumentosPedido(pedidoActualId)
}

async function cargarProductosPedido(pedidoId) {
  const { data: items } = await db.from('pedido_items')
    .select('*, productos(descripcion, codigo, unidad, tipo_precio, unidades_por_caja)')
    .eq('pedido_id', pedidoId)
  const el = document.getElementById('productos-pedido')
  if (!items || items.length === 0) { el.innerHTML = '<p class="vacio">Sin productos</p>'; return }

  // Traer bonificación del cliente y total_kg del pedido para el resumen de entrega
  const { data: ped } = await db.from('pedidos').select('total_kg, clientes(bonificacion_pct)').eq('id', pedidoId).single()
  const bonif = Number(ped?.clientes?.bonificacion_pct) || 0
  const kgPedido = Number(ped?.total_kg) || 0
  const kgBonif = kgPedido * (bonif / 100)
  const kgEntregar = kgPedido + kgBonif

  el.innerHTML = `<table class="tabla tabla-responsive">
    <thead><tr><th>Producto</th><th>Cantidad</th><th>Kg</th><th>Precio unit.</th><th>Subtotal</th></tr></thead>
    <tbody>
      ${items.map(i => `<tr>
        <td data-label="Producto"><b>${i.productos?.descripcion || '-'}</b><br><small>${i.productos?.codigo || ''}</small></td>
        <td data-label="Cantidad">${textoCantidadItem(i)}</td>
        <td data-label="Kg">${Number(i.kg) > 0 ? Number(i.kg).toLocaleString('es-AR',{maximumFractionDigits:1}) + ' kg' : '-'}</td>
        <td data-label="Precio unit.">$${Number(i.precio_unitario).toLocaleString('es-AR')}</td>
        <td data-label="Subtotal"><b>$${Number(i.subtotal).toLocaleString('es-AR')}</b></td>
      </tr>`).join('')}
    </tbody></table>
    ${bonif > 0 && kgPedido > 0 ? `
      <div class="bonif-box" style="margin-top:12px">
        <i class="ti ti-gift" aria-hidden="true"></i> <b>Bonificación ${bonif}% en producto</b>
        <div style="margin-top:6px;font-size:13px;display:flex;flex-direction:column;gap:3px">
          <div style="display:flex;justify-content:space-between"><span>Pedido:</span><span>${kgPedido.toLocaleString('es-AR',{maximumFractionDigits:1})} kg</span></div>
          <div style="display:flex;justify-content:space-between;color:#1d9e75"><span>Bonificación:</span><span>+ ${kgBonif.toLocaleString('es-AR',{maximumFractionDigits:1})} kg</span></div>
          <div style="display:flex;justify-content:space-between;font-weight:700;border-top:1px solid rgba(0,0,0,0.1);padding-top:4px;margin-top:2px"><span>Entregar total:</span><span>${kgEntregar.toLocaleString('es-AR',{maximumFractionDigits:1})} kg</span></div>
        </div>
      </div>` : ''}`
}

async function cargarCobrosPedido(pedidoId) {
  const { data: pedido } = await db.from('pedidos').select('subtotal, descuento, iva_total, iva_rg, total, monto_cobrado, estado_cobro, total_kg').eq('id', pedidoId).single()
  const { data: cobros } = await db.from('cobros').select('*').eq('pedido_id', pedidoId).order('created_at')
  const total = Number(pedido?.total || 0)
  const cobrado = Number(pedido?.monto_cobrado || 0)
  const pendiente = total - cobrado
  const pct = total > 0 ? Math.min((cobrado / total) * 100, 100) : 0

  // Reconstruir el desglose fiscal a partir de lo guardado
  const subtotal = Number(pedido?.subtotal || 0)
  const descuento = Number(pedido?.descuento || 0)
  const ivaTotal = Number(pedido?.iva_total || 0)
  const ivaRG = Number(pedido?.iva_rg || 0)
  const neto = subtotal - descuento
  // La parte facturada sale del IVA: parteFacturada = iva_total / 0.21
  const parteFacturada = ivaTotal > 0 ? ivaTotal / 0.21 : 0
  const parteRemito = Math.max(neto - parteFacturada, 0)
  const kgTotal = Number(pedido?.total_kg) || 0

  const desgloseEl = document.getElementById('desglose-fiscal-pedido')
  if (desgloseEl) {
    desgloseEl.innerHTML = `
      <div class="resumen-fiscal">
        <div class="fiscal-fila"><span>Subtotal:</span><span>$${subtotal.toLocaleString('es-AR')}</span></div>
        ${descuento > 0 ? `<div class="fiscal-fila"><span>Descuento:</span><span>- $${descuento.toLocaleString('es-AR')}</span></div>` : ''}
        <div class="fiscal-fila"><span>Neto:</span><span>$${neto.toLocaleString('es-AR')}</span></div>
        <div class="fiscal-separador"></div>
        ${parteRemito > 0 ? `<div class="fiscal-fila"><span>Parte Remito:</span><span>$${Math.round(parteRemito).toLocaleString('es-AR')}</span></div>` : ''}
        ${parteFacturada > 0 ? `<div class="fiscal-fila"><span>Parte Factura:</span><span>$${Math.round(parteFacturada).toLocaleString('es-AR')}</span></div>` : ''}
        ${ivaTotal > 0 ? `<div class="fiscal-fila"><span>IVA 21% s/factura:</span><span>$${ivaTotal.toLocaleString('es-AR')}</span></div>` : ''}
        ${ivaRG > 0 ? `<div class="fiscal-fila"><span>IVA RG-5329 3% s/factura:</span><span>$${ivaRG.toLocaleString('es-AR')}</span></div>` : ''}
        ${ivaTotal === 0 && parteRemito > 0 ? `<div class="fiscal-fila"><span>Todo Remito (sin IVA)</span><span></span></div>` : ''}
        ${kgTotal > 0 ? `<div class="fiscal-fila"><span>Total kg:</span><span>${kgTotal.toLocaleString('es-AR',{maximumFractionDigits:1})} kg</span></div>` : ''}
        <div class="fiscal-fila total-fila"><span>TOTAL:</span><span>$${total.toLocaleString('es-AR')}</span></div>
        ${(rolUsuarioActual === 'admin' || rolUsuarioActual === 'empresa') ? `<div style="text-align:right;margin-top:8px"><button onclick="editarTotalPedido('${pedidoId}',${total})" style="background:#fff;border:0.5px solid var(--color-border-tertiary);color:var(--color-marca);border-radius:8px;padding:6px 12px;font-size:12px;cursor:pointer"><i class="ti ti-pencil" aria-hidden="true"></i> Ajustar total</button></div>` : ''}
      </div>`
  }

  document.getElementById('resumen-cobro').innerHTML = `
    <div class="cobro-resumen">
      <div class="cobro-barra-wrap">
        <div class="cobro-barra"><div class="cobro-barra-fill" style="width:${pct}%"></div></div>
        <span>${Math.round(pct)}%</span>
      </div>
      <div class="cobro-numeros">
        <span>Total: <b>$${total.toLocaleString('es-AR')}</b></span>
        <span>Cobrado: <b class="verde">$${cobrado.toLocaleString('es-AR')}</b></span>
        <span>Pendiente: <b class="${pendiente > 0 ? 'rojo' : 'verde'}">$${pendiente.toLocaleString('es-AR')}</b></span>
      </div>
    </div>`
  const listEl = document.getElementById('lista-cobros-pedido')
  if (!cobros || cobros.length === 0) { listEl.innerHTML = '<p class="vacio">Sin cobros registrados</p>'; return }
  const puedeBorrarCobro = rolUsuarioActual === 'admin' || rolUsuarioActual === 'empresa' || rolUsuarioActual === 'vendedor'
  const puedeEditarMonto = rolUsuarioActual === 'admin' || rolUsuarioActual === 'empresa'
  listEl.innerHTML = cobros.map(c => `
    <div class="cobro-item">
      <div class="cobro-item-info">
        <span class="cobro-medio">${iconMedio(c.medio_pago)} ${labelMedio(c.medio_pago)}</span>
        <span class="cobro-monto">$${Number(c.monto).toLocaleString('es-AR')}</span>
        ${c.fecha_vencimiento_cheque ? `<span class="cobro-cheque-fecha"><i class="ti ti-calendar" aria-hidden="true"></i> Cheque vence: ${formatFecha(c.fecha_vencimiento_cheque)}</span>` : ''}
        ${c.nota ? `<span class="cobro-nota"><i class="ti ti-note" aria-hidden="true"></i> ${c.nota}</span>` : ''}
        <span class="cobro-fecha">${formatFechaHora(c.created_at)}</span>
      </div>
      <div style="display:flex;gap:6px;align-items:center;flex-shrink:0">
        ${c.foto_url ? `<a href="${c.foto_url}" target="_blank" class="btn-ver"><i class="ti ti-camera" aria-hidden="true"></i> Ver</a>` : ''}
        ${c.foto_url ? `<button onclick="comprobanteAPDF('${c.foto_url}','Comprobante-${labelMedio(c.medio_pago)}')" title="Compartir como PDF" style="background:#fff;border:0.5px solid var(--color-border-tertiary);color:var(--color-marca);border-radius:8px;padding:6px 9px;font-size:12px;cursor:pointer"><i class="ti ti-file-download" aria-hidden="true"></i> PDF</button>` : ''}
        ${puedeEditarMonto ? `<button onclick="editarMontoCobro('${c.id}','${pedidoId}',${Number(c.monto)})" title="Editar cobro" style="background:#fff;border:0.5px solid var(--color-border-tertiary);color:var(--color-marca);border-radius:8px;padding:6px 9px;font-size:12px;cursor:pointer"><i class="ti ti-pencil" aria-hidden="true"></i></button>` : ''}
        ${puedeBorrarCobro ? `<button onclick="eliminarCobro('${c.id}','${pedidoId}')" title="Eliminar cobro" style="background:#fff;border:0.5px solid #f0c4c4;color:#e24b4a;border-radius:8px;padding:6px 9px;font-size:12px;cursor:pointer"><i class="ti ti-trash" aria-hidden="true"></i></button>` : ''}
      </div>
    </div>`).join('')
}

// Editar el monto de un cobro ya cargado (admin/empresa) y recalcular el pedido
let _editarCobroId = null
let _editarCobroPedidoId = null
let _editarCobroFotoActual = null

async function editarMontoCobro(cobroId, pedidoId, montoActual) {
  // Traer el cobro completo para precargar el modal
  const { data: c } = await db.from('cobros').select('*').eq('id', cobroId).single()
  if (!c) { avisar('No se encontró el cobro'); return }
  _editarCobroId = cobroId
  _editarCobroPedidoId = pedidoId
  _editarCobroFotoActual = c.foto_url || null

  document.getElementById('ec-medio').value = c.medio_pago || 'efectivo'
  document.getElementById('ec-monto').value = Number(c.monto)
  document.getElementById('ec-nota').value = c.nota || ''
  document.getElementById('ec-foto').value = ''
  document.getElementById('ec-foto-actual').innerHTML = c.foto_url
    ? `<a href="${c.foto_url}" target="_blank" style="color:var(--color-marca)">Ver comprobante actual</a>`
    : 'Sin comprobante cargado'
  document.getElementById('ec-error').style.display = 'none'
  document.getElementById('modal-editar-cobro').style.display = 'flex'
}

function cerrarEditarCobro() {
  document.getElementById('modal-editar-cobro').style.display = 'none'
  _editarCobroId = null; _editarCobroPedidoId = null; _editarCobroFotoActual = null
}

async function guardarEdicionCobro() {
  if (!_editarCobroId) return
  const medio = document.getElementById('ec-medio').value
  const monto = parseFloat(document.getElementById('ec-monto').value)
  const nota  = document.getElementById('ec-nota').value.trim()
  const foto  = document.getElementById('ec-foto').files[0]
  const errEl = document.getElementById('ec-error')
  if (!monto || monto <= 0) { errEl.textContent = 'Ingresá un monto válido'; errEl.style.display = 'block'; return }

  const pedidoId = _editarCobroPedidoId
  const cobroId = _editarCobroId

  // Subir nueva foto si se eligió una
  let fotoUrl = _editarCobroFotoActual
  if (foto) {
    const ext = foto.name.split('.').pop()
    const path = `${pedidoId}/${medio}_${Date.now()}.${ext}`
    const { error: upErr } = await db.storage.from('comprobantes').upload(path, foto, { upsert: true })
    if (upErr) { errEl.textContent = 'Error al subir la foto: ' + upErr.message; errEl.style.display = 'block'; return }
    const { data: ud } = db.storage.from('comprobantes').getPublicUrl(path)
    fotoUrl = ud.publicUrl
  }

  const estadoMap = { efectivo:'cobrado_efectivo', transferencia:'cobrado_transferencia', cheque:'cobrado_cheque', echeq:'cobrado_cheque' }
  const { error } = await db.from('cobros').update({
    monto, medio_pago: medio, nota: nota || null,
    estado: estadoMap[medio] || 'cobrado_efectivo', foto_url: fotoUrl
  }).eq('id', cobroId)
  if (error) { errEl.textContent = 'Error: ' + error.message; errEl.style.display = 'block'; return }

  // Recalcular el total cobrado del pedido
  const { data: cobros } = await db.from('cobros').select('monto').eq('pedido_id', pedidoId)
  const nuevoCobrado = (cobros || []).reduce((s, cc) => s + Number(cc.monto), 0)
  const { data: ped } = await db.from('pedidos').select('total, etapa').eq('id', pedidoId).single()
  const total = Number(ped?.total || 0)
  const estado = nuevoCobrado <= 0 ? 'pendiente' : (nuevoCobrado >= total - 0.01 ? 'cobrado' : 'parcial')
  const upd = { monto_cobrado: nuevoCobrado, estado_cobro: estado }
  if (estado === 'cobrado') upd.etapa = 'cobrado'
  else if (ped?.etapa === 'cobrado') upd.etapa = 'recibido'
  await db.from('pedidos').update(upd).eq('id', pedidoId)

  await registrarHistorial(pedidoId, 'cobro_registrado', `Cobro editado: ${labelMedio(medio)} por $${monto.toLocaleString('es-AR')}`)
  cerrarEditarCobro()
  avisar('Cobro actualizado', 'ok')
  await abrirPedido(pedidoId)
}

// Editar el total del pedido (admin/empresa) — para cuando la factura real difiere del calculado
async function editarTotalPedido(pedidoId, totalActual) {
  const nuevoStr = prompt('Nuevo total del pedido (ajuste manual):', Math.round(totalActual))
  if (nuevoStr === null) return
  const nuevoTotal = parseFloat(String(nuevoStr).replace(/\./g, '').replace(',', '.'))
  if (isNaN(nuevoTotal) || nuevoTotal <= 0) { avisar('Ingresá un total válido'); return }

  const ok = await confirmar(`¿Cambiar el total del pedido a $${nuevoTotal.toLocaleString('es-AR')}? Esto ajusta el monto a cobrar.`, 'Ajustar total')
  if (!ok) return

  // Recalcular estado de cobro según lo ya cobrado
  const { data: ped } = await db.from('pedidos').select('monto_cobrado, etapa').eq('id', pedidoId).single()
  const cobrado = Number(ped?.monto_cobrado || 0)
  const estado = cobrado <= 0 ? 'pendiente' : (cobrado >= nuevoTotal - 0.01 ? 'cobrado' : 'parcial')
  const upd = { total: nuevoTotal, estado_cobro: estado }
  if (estado === 'cobrado' && ped?.etapa !== 'cobrado') upd.etapa = 'cobrado'
  else if (estado !== 'cobrado' && ped?.etapa === 'cobrado') upd.etapa = 'recibido'

  const { error } = await db.from('pedidos').update(upd).eq('id', pedidoId)
  if (error) { avisar('Error: ' + error.message); return }
  await registrarHistorial(pedidoId, 'estado_cambiado', `Total ajustado manualmente a $${nuevoTotal.toLocaleString('es-AR')}`)
  avisar('Total actualizado', 'ok')
  await abrirPedido(pedidoId)
}

// Convierte la imagen de un comprobante en PDF y lo comparte (o descarga)
async function comprobanteAPDF(url, nombreBase) {
  if (!window.jspdf) { window.open(url, '_blank'); return }
  avisar('Generando PDF...', 'info')
  try {
    const resp = await fetch(url)
    const blobImg = await resp.blob()
    const dataUrl = await new Promise((res, rej) => {
      const r = new FileReader()
      r.onload = () => res(r.result)
      r.onerror = rej
      r.readAsDataURL(blobImg)
    })

    // Medir la imagen para encajarla bien en la hoja
    const img = new Image()
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = dataUrl })

    const { jsPDF } = window.jspdf
    const pdf = new jsPDF('p', 'mm', 'a4')
    const pw = pdf.internal.pageSize.getWidth()
    const ph = pdf.internal.pageSize.getHeight()
    const margen = 10
    const maxW = pw - margen * 2
    const maxH = ph - margen * 2
    let w = maxW
    let h = (img.height * w) / img.width
    if (h > maxH) { h = maxH; w = (img.width * h) / img.height }
    const x = (pw - w) / 2
    pdf.addImage(dataUrl, 'JPEG', x, margen, w, h)

    const nombre = `${(nombreBase || 'Comprobante').replace(/\s+/g, '-')}.pdf`
    const blobPdf = pdf.output('blob')
    const file = new File([blobPdf], nombre, { type: 'application/pdf' })

    document.getElementById('modal-aviso').style.display = 'none'

    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: nombre }) } catch (e) {}
    } else {
      const u = URL.createObjectURL(blobPdf)
      const a = document.createElement('a')
      a.href = u; a.download = nombre; a.click()
      URL.revokeObjectURL(u)
    }
  } catch (e) {
    avisar('No se pudo generar el PDF del comprobante: ' + e.message)
  }
}

// Elimina un cobro y recalcula el estado de cobro del pedido
async function eliminarCobro(cobroId, pedidoId) {
  const { data: cobro } = await db.from('cobros').select('monto, medio_pago').eq('id', cobroId).single()
  if (!cobro) return
  const ok = await confirmar(`¿Eliminar este cobro de $${Number(cobro.monto).toLocaleString('es-AR')}? Se va a recalcular el saldo del pedido.`, 'Eliminar')
  if (!ok) return

  const { error } = await db.from('cobros').delete().eq('id', cobroId)
  if (error) { avisar('No se pudo eliminar el cobro: ' + error.message); return }

  // Recalcular el total cobrado a partir de los cobros que quedaron
  const { data: restantes } = await db.from('cobros').select('monto').eq('pedido_id', pedidoId)
  const nuevoCobrado = (restantes || []).reduce((s, c) => s + Number(c.monto), 0)
  const { data: ped } = await db.from('pedidos').select('total, etapa').eq('id', pedidoId).single()
  const total = Number(ped?.total || 0)
  const nuevoEstadoCobro = nuevoCobrado <= 0 ? 'pendiente' : (nuevoCobrado >= total - 0.01 ? 'cobrado' : 'parcial')

  const upd = { monto_cobrado: nuevoCobrado, estado_cobro: nuevoEstadoCobro }
  // Si el pedido estaba marcado como cobrado y ya no lo está, volver la etapa a 'recibido'
  if (ped?.etapa === 'cobrado' && nuevoEstadoCobro !== 'cobrado') upd.etapa = 'recibido'
  await db.from('pedidos').update(upd).eq('id', pedidoId)

  await registrarHistorial(pedidoId, 'cobro_eliminado', `Se eliminó un cobro de ${labelMedio(cobro.medio_pago)} por $${Number(cobro.monto).toLocaleString('es-AR')}`)
  avisar('Cobro eliminado correctamente')
  await abrirPedido(pedidoId)
}

async function cargarHistorialPedido(pedidoId) {
  const { data: historial } = await db.from('historial_pedido')
    .select('*, perfiles(nombre_completo)')
    .eq('pedido_id', pedidoId).order('created_at', { ascending: false })
  const el = document.getElementById('historial-pedido')
  if (!historial || historial.length === 0) { el.innerHTML = '<p class="vacio">Sin actividad</p>'; return }
  el.innerHTML = historial.map(h => `
    <div class="historial-item">
      <div class="historial-icono">${iconAccion(h.accion)}</div>
      <div class="historial-info">
        <span class="historial-detalle">${h.detalle}</span>
        <span class="historial-quien">${h.perfiles?.nombre_completo || 'Sistema'} — ${formatFechaHora(h.created_at)}</span>
      </div>
    </div>`).join('')
}

async function registrarHistorial(pedidoId, accion, detalle, fechaISO) {
  const row = { pedido_id: pedidoId, usuario_id: usuarioActual?.id, accion, detalle }
  if (fechaISO) row.created_at = fechaISO
  await db.from('historial_pedido').insert(row)
}

function abrirSubirDocumento() {
  document.getElementById('form-subir-documento').style.display = 'block'
  // Precargar la fecha de hoy (obligatoria, pero editable)
  const fd = document.getElementById('fecha-documento')
  if (fd && !fd.value) fd.value = new Date().toISOString().split('T')[0]
}
function cancelarSubirDocumento() { document.getElementById('form-subir-documento').style.display = 'none' }

async function subirDocumento() {
  const tipo    = document.getElementById('tipo-documento').value
  const archivo = document.getElementById('archivo-documento').files[0]
  const nota    = document.getElementById('nota-documento').value.trim()
  const fechaDoc = document.getElementById('fecha-documento')?.value
  if (!archivo) { avisar('Seleccioná un archivo'); return }
  if (!fechaDoc) { avisar('Poné la fecha del documento (factura o remito)'); return }
  const ext = archivo.name.split('.').pop()
  const nombre = `${pedidoActualId}/${tipo}_${Date.now()}.${ext}`
  const { error: uploadError } = await db.storage.from('documentos').upload(nombre, archivo, { upsert: true })
  if (uploadError) { avisar('Error al subir: ' + uploadError.message); return }
  const { data: urlData } = db.storage.from('documentos').getPublicUrl(nombre)
  // Fecha del documento: la elegida, o ahora
  const hoyStr = new Date().toISOString().split('T')[0]
  const fechaDocISO = (fechaDoc && fechaDoc !== hoyStr) ? new Date(fechaDoc + 'T12:00:00').toISOString() : new Date().toISOString()
  const docData = {
    pedido_id: pedidoActualId, tipo, archivo_url: urlData.publicUrl,
    archivo_tipo: archivo.type === 'application/pdf' ? 'pdf' : 'imagen',
    nota: nota || null, subido_por: usuarioActual.id, verificacion: 'pendiente',
    fecha_documento: fechaDoc, created_at: fechaDocISO
  }
  await db.from('documentos_pedido').insert(docData)

  // Vencimiento por parte: la factura vence a los "días factura" desde la fecha
  // de la factura; el remito a los "días remito" desde la fecha del remito. El
  // vencimiento del pedido es el más próximo de las partes cargadas.
  await recalcularVencimientoPedido(pedidoActualId)

  await registrarHistorial(pedidoActualId, 'documento_subido', `Se subió ${labelTipoDoc(tipo)}`, fechaDocISO)
  cancelarSubirDocumento()
  await abrirPedido(pedidoActualId)
}

// Devuelve el vencimiento de cada parte del pedido: { factura, remito } (fechas 'YYYY-MM-DD' o null)
async function vencimientosPorParte(pedidoId) {
  const { data: ped } = await db.from('pedidos')
    .select('clientes(dias_venc_factura, dias_venc_remito, dias_vencimiento)').eq('id', pedidoId).single()
  const cli = ped?.clientes || {}
  const diasFac = Number(cli.dias_venc_factura ?? cli.dias_vencimiento) || 0
  const diasRem = Number(cli.dias_venc_remito ?? cli.dias_vencimiento) || 0
  const { data: docs } = await db.from('documentos_pedido')
    .select('tipo, fecha_documento').eq('pedido_id', pedidoId)
  let vf = null, vr = null
  for (const d of (docs || [])) {
    if (!d.fecha_documento) continue
    const esFac = d.tipo && d.tipo.startsWith('factura')
    const dias = esFac ? diasFac : diasRem
    if (dias <= 0) continue
    const v = new Date(new Date(d.fecha_documento + 'T12:00:00').getTime() + dias * 86400000).toISOString().split('T')[0]
    if (esFac) { if (!vf || v < vf) vf = v } else { if (!vr || v < vr) vr = v }
  }
  return { factura: vf, remito: vr }
}

// Recalcula el vencimiento del pedido = el más próximo de sus partes
async function recalcularVencimientoPedido(pedidoId) {
  const { factura, remito } = await vencimientosPorParte(pedidoId)
  const candidatos = [factura, remito].filter(Boolean).sort()
  if (candidatos.length === 0) return
  await db.from('pedidos').update({ fecha_vencimiento_cobro: candidatos[0] }).eq('id', pedidoId)
}

// Desde la lista de Cobranza: abre el pedido (en su sección) y despliega el cobro con split
async function irACobrarPedido(id) {
  mostrarSeccion('pedidos')        // pasar a la sección Pedidos para que el detalle se vea
  await abrirPedido(id)            // abrir el detalle del pedido
  await abrirAgregarCobro()        // desplegar el cobro con split
  const f = document.getElementById('form-agregar-cobro')
  if (f) f.scrollIntoView({ behavior: 'smooth', block: 'center' })
}

let _cobroModalAbierto = false

// Construye el HTML del formulario de cobro con split (se usa inline y en el modal)
function _splitFormHTML(p, cobros, cancelOnclick) {
  const total = Number(p.total), ivaTotal = Number(p.iva_total || 0), ivaRG = Number(p.iva_rg || 0)
  const parteFac = ivaTotal > 0 ? Math.round(ivaTotal / 0.21 + ivaTotal + ivaRG) : 0
  const parteRem = Math.max(Math.round(total - parteFac), 0)
  const esMixto = parteFac > 0 && parteRem > 0
  let cobRem = 0, cobFac = 0
  for (const c of (cobros || [])) {
    const n = (c.nota || '').toLowerCase()
    if (n.includes('remito')) cobRem += Number(c.monto)
    else if (n.includes('factura')) cobFac += Number(c.monto)
  }
  const pendRem = Math.max(parteRem - cobRem, 0)
  const pendFac = Math.max(parteFac - cobFac, 0)
  const pendiente = Math.max(total - Number(p.monto_cobrado || 0), 0)
  const selMedio = (def) => `<select class="pc-medio">
      <option value="efectivo" ${def==='efectivo'?'selected':''}>💵 Efectivo</option>
      <option value="transferencia" ${def==='transferencia'?'selected':''}>🏦 Transferencia</option>
      <option value="cheque" ${def==='cheque'?'selected':''}>📋 Cheque</option>
      <option value="echeq" ${def==='echeq'?'selected':''}>📱 Echeq</option>
    </select>`
  const bloque = (key, titulo, montoPre, medioDef, conCheck) => `
    <div class="parte-cobro" data-parte="${key}" style="border:0.5px solid var(--color-border-tertiary);border-radius:10px;padding:12px;margin-bottom:10px">
      ${conCheck ? `<label style="display:flex;align-items:center;gap:8px;font-weight:600;margin-bottom:10px;cursor:pointer"><input type="checkbox" class="pc-check" checked> ${titulo}</label>` : `<div style="font-weight:600;margin-bottom:10px">${titulo}</div>`}
      <div class="pc-body" style="display:flex;flex-direction:column;gap:8px">
        <div class="campo"><label>Monto</label><div class="input-con-sufijo"><span>$</span><input type="number" class="pc-monto" value="${montoPre}"></div></div>
        <div class="campo"><label>Forma de pago</label>${selMedio(medioDef)}</div>
        <div class="campo pc-cheque" style="display:none"><label>Vencimiento del cheque</label><input type="date" class="pc-fecha-cheque"></div>
        <div class="campo"><label>Comprobante (foto)</label><input type="file" class="pc-foto" accept="image/*"></div>
      </div>
    </div>`
  const bloques = esMixto
    ? `<div style="font-size:12px;color:var(--color-text-tertiary);margin-bottom:8px">Pedido mixto — cobrá cada parte con su forma de pago. Destildá la que no cobres ahora.</div>
       ${bloque('remito','💵 Parte remito (efectivo)', pendRem, 'efectivo', true)}
       ${bloque('factura','🏦 Parte factura (transferencia)', pendFac, 'transferencia', true)}`
    : bloque('unico', 'Cobro', pendiente, 'efectivo', false)
  return `
    ${bloques}
    <div class="campo"><label>Nota (opcional)</label><input type="text" class="cobro-nota-split" placeholder="Referencia, banco..."></div>
    <div class="form-botones"><button class="btn-cancelar" onclick="${cancelOnclick}">Cancelar</button><button class="btn-guardar-inline" onclick="guardarCobroSplit()">✅ Registrar cobro</button></div>`
}

function _wireSplit(cont) {
  cont.querySelectorAll('.parte-cobro').forEach(el => {
    const check = el.querySelector('.pc-check')
    const body  = el.querySelector('.pc-body')
    if (check) check.onchange = () => { body.style.opacity = check.checked ? '1' : '0.4'; body.querySelectorAll('input,select').forEach(i => i.disabled = !check.checked) }
    const medio = el.querySelector('.pc-medio')
    const cheq  = el.querySelector('.pc-cheque')
    medio.onchange = () => { cheq.style.display = (medio.value === 'cheque' || medio.value === 'echeq') ? 'block' : 'none' }
  })
}

// Cobro en modal (desde la lista de Cobranza): aparece un cuadro en el mismo lugar
async function abrirCobroModal(pedidoId) {
  pedidoActualId = pedidoId
  _cobroModalAbierto = true
  const modal = document.getElementById('modal-cobro-split')
  if (modal.parentElement !== document.body) document.body.appendChild(modal)  // evitar quedar atrapado en una sección oculta
  const body  = document.getElementById('mcs-body')
  modal.style.display = 'flex'
  body.innerHTML = '<p class="vacio" style="padding:10px">Cargando...</p>'
  const { data: p } = await db.from('pedidos').select('total, monto_cobrado, iva_total, iva_rg, clientes(razon_social)').eq('id', pedidoId).single()
  const { data: cobros } = await db.from('cobros').select('monto, nota').eq('pedido_id', pedidoId)
  document.getElementById('mcs-titulo').textContent = 'Cobrar — ' + (p.clientes?.razon_social || 'Pedido')
  body.innerHTML = _splitFormHTML(p, cobros, 'cerrarCobroModal()')
  _wireSplit(body)
}
function cerrarCobroModal() { const m = document.getElementById('modal-cobro-split'); if (m) m.style.display = 'none'; _cobroModalAbierto = false }

// Cobro inline (dentro del detalle del pedido, botón "+ Agregar cobro")
async function abrirAgregarCobro() {
  const cont = document.getElementById('form-agregar-cobro')
  cont.style.display = 'block'
  cont.innerHTML = '<p class="vacio" style="padding:10px">Cargando...</p>'
  _cobroModalAbierto = false
  const { data: p } = await db.from('pedidos').select('total, monto_cobrado, iva_total, iva_rg').eq('id', pedidoActualId).single()
  const { data: cobros } = await db.from('cobros').select('monto, nota').eq('pedido_id', pedidoActualId)
  cont.innerHTML = _splitFormHTML(p, cobros, 'cancelarAgregarCobro()')
  _wireSplit(cont)
}
function cancelarAgregarCobro() { const c = document.getElementById('form-agregar-cobro'); c.style.display = 'none' }

async function guardarCobroSplit() {
  const scope = _cobroModalAbierto ? document.getElementById('modal-cobro-split') : document.getElementById('form-agregar-cobro')
  const items = []
  for (const el of scope.querySelectorAll('.parte-cobro')) {
    const check = el.querySelector('.pc-check')
    if (check && !check.checked) continue
    const monto = parseFloat(el.querySelector('.pc-monto').value)
    if (!monto || monto <= 0) continue
    items.push({
      monto, parteKey: el.dataset.parte,
      medio: el.querySelector('.pc-medio').value,
      foto:  el.querySelector('.pc-foto').files[0],
      fechaCheque: el.querySelector('.pc-fecha-cheque')?.value || null
    })
  }
  if (items.length === 0) { avisar('Marcá al menos una parte y poné el monto'); return }

  try {
  const notaGral = scope.querySelector('.cobro-nota-split')?.value.trim() || ''
  const { data: pedido } = await db.from('pedidos').select('total, monto_cobrado').eq('id', pedidoActualId).single()
  let nuevoMonto = Number(pedido.monto_cobrado)
  const estadoMap = { efectivo:'cobrado_efectivo', transferencia:'cobrado_transferencia', cheque:'cobrado_cheque', echeq:'cobrado_cheque' }

  for (const it of items) {
    let fotoUrl = null
    if (it.foto) {
      const ext = it.foto.name.split('.').pop()
      const path = `${pedidoActualId}/${it.medio}_${Date.now()}_${it.parteKey}.${ext}`
      const { error: upErr } = await db.storage.from('comprobantes').upload(path, it.foto, { upsert: true })
      if (!upErr) { const { data: ud } = db.storage.from('comprobantes').getPublicUrl(path); fotoUrl = ud.publicUrl }
    }
    const etiqueta = it.parteKey === 'remito' ? 'Remito' : it.parteKey === 'factura' ? 'Factura' : ''
    const nota = [etiqueta, notaGral].filter(Boolean).join(' · ') || null
    const { error } = await db.from('cobros').insert({
      pedido_id: pedidoActualId, vendedor_id: usuarioActual.id,
      estado: estadoMap[it.medio] || 'cobrado_efectivo', monto: it.monto, medio_pago: it.medio,
      foto_url: fotoUrl, nota, fecha_vencimiento_cheque: it.fechaCheque
    })
    if (error) { avisar('Error al registrar: ' + error.message); return }
    nuevoMonto += it.monto
    await registrarHistorial(pedidoActualId, 'cobro_registrado', `${labelMedio(it.medio)} por $${it.monto.toLocaleString('es-AR')}${etiqueta ? ' (' + etiqueta + ')' : ''}`)
  }

  const pagoCompleto = (Number(pedido.total) - nuevoMonto) <= 0.01
  const estadoPedido = pagoCompleto ? 'cobrado' : (nuevoMonto > 0 ? 'parcial' : 'pendiente')
  const upd = { monto_cobrado: nuevoMonto, estado_cobro: estadoPedido }
  if (pagoCompleto) upd.etapa = 'cobrado'
  await db.from('pedidos').update(upd).eq('id', pedidoActualId)
  if (_cobroModalAbierto) {
    cerrarCobroModal()
    avisar('Cobro registrado ✓')
    if (typeof cargarCobranza === 'function') cargarCobranza()
  } else {
    cancelarAgregarCobro()
    await abrirPedido(pedidoActualId)
  }
  } catch (e) {
    avisar('No se pudo registrar el cobro: ' + (e && e.message ? e.message : e))
  }
}

async function guardarCobro() {
  const medio  = document.getElementById('cobro-medio').value
  const monto  = parseFloat(document.getElementById('cobro-monto').value)
  const nota   = document.getElementById('cobro-nota').value.trim()
  const foto   = document.getElementById('cobro-foto').files[0]
  const fechaCheque = document.getElementById('cobro-fecha-cheque').value
  if (!monto || monto <= 0) { avisar('Ingresá un monto válido'); return }
  const { data: pedido } = await db.from('pedidos').select('total, monto_cobrado').eq('id', pedidoActualId).single()
  const pendiente = Number(pedido.total) - Number(pedido.monto_cobrado)
  // Permitir cobrar de más (sobrepago), pero avisar para evitar errores de tipeo
  if (monto > pendiente + 0.01) {
    const exceso = monto - pendiente
    const ok = await confirmar(`El monto supera el saldo pendiente ($${pendiente.toLocaleString('es-AR')}) en $${exceso.toLocaleString('es-AR')}. ¿Registrar igual?`, 'Registrar')
    if (!ok) return
  }
  let fotoUrl = null
  if (foto) {
    const ext = foto.name.split('.').pop()
    const path = `${pedidoActualId}/${medio}_${Date.now()}.${ext}`
    const { error: upErr } = await db.storage.from('comprobantes').upload(path, foto, { upsert: true })
    if (!upErr) { const { data: ud } = db.storage.from('comprobantes').getPublicUrl(path); fotoUrl = ud.publicUrl }
  }
  const { data: cobrosAnt } = await db.from('cobros').select('medio_pago').eq('pedido_id', pedidoActualId)
  const hayOtroMedio = cobrosAnt?.some(c => c.medio_pago !== medio)
  const nuevoMonto = Number(pedido.monto_cobrado) + monto
  const nuevoPendiente = Number(pedido.total) - nuevoMonto
  const pagoCompleto = nuevoPendiente <= 0.01  // incluye sobrepago (pendiente negativo)
  const estadoMap = { efectivo:'cobrado_efectivo', transferencia:'cobrado_transferencia', cheque:'cobrado_cheque', echeq:'cobrado_cheque' }
  // Estado del COBRO (según el medio de pago)
  const estadoCobroRegistro = estadoMap[medio] || 'cobrado_efectivo'
  // Estado de cobro del PEDIDO (pendiente / parcial / cobrado)
  const estadoCobroPedido = pagoCompleto ? 'cobrado' : (nuevoMonto > 0 ? 'parcial' : 'pendiente')
  const { error } = await db.from('cobros').insert({
    pedido_id: pedidoActualId, vendedor_id: usuarioActual.id,
    estado: estadoCobroRegistro, monto, medio_pago: medio,
    foto_url: fotoUrl, nota: nota || null,
    fecha_vencimiento_cheque: fechaCheque || null
  })
  if (error) { avisar('Error: ' + error.message); return }
  const updateData = { monto_cobrado: nuevoMonto, estado_cobro: estadoCobroPedido }
  if (pagoCompleto) updateData.etapa = 'cobrado'
  await db.from('pedidos').update(updateData).eq('id', pedidoActualId)
  await registrarHistorial(pedidoActualId, 'cobro_registrado', `${labelMedio(medio)} por $${monto.toLocaleString('es-AR')}`)
  cancelarAgregarCobro()
  document.getElementById('cobro-monto').value = ''
  document.getElementById('cobro-nota').value = ''
  document.getElementById('cobro-foto').value = ''
  await abrirPedido(pedidoActualId)
}


// ================================================
// KANBAN DE PEDIDOS
// ================================================

const ETAPAS_KANBAN = [
  { id: 'pedido',    label: 'Pedido',    icono: 'ti-package',      color: '#888780', bg: 'var(--color-background-secondary)' },
  { id: 'facturado', label: 'Facturado', icono: 'ti-file-invoice', color: '#378add', bg: '#e3f2fd' },
  { id: 'enviado',   label: 'Enviado',   icono: 'ti-truck',        color: '#1d9e75', bg: '#e8f5e9' },
  { id: 'recibido',  label: 'Recibido',  icono: 'ti-hand-stop',    color: '#ba7517', bg: '#fff8e1' },
  { id: 'cobrado',   label: 'Cobrado',   icono: 'ti-circle-check', color: '#1d9e75', bg: '#e8f5e9' },
]

// Cliente seleccionado en el filtro del kanban
let _filtroClienteId   = null
let _filtroClienteNombre = null
let _filtroClientesCache = []

async function cargarPedidos() {
  const rol = await cargarRolUsuario()
  const esCliente = rol === 'cliente'

  // Pestañas solo para admin/vendedor
  const pestanas = document.getElementById('pedidos-pestanas')
  if (pestanas) pestanas.style.display = esCliente ? 'none' : 'flex'

  // El cliente no ve el buscador de clientes (es uno solo); sí puede filtrar por fecha
  const filtroCliBox = document.getElementById('filtro-cliente-display')
  if (filtroCliBox) filtroCliBox.parentElement.style.display = esCliente ? 'none' : 'block'

  if (!esCliente) {
    await cargarPedidosPorAprobar()
  }

  await cargarPedidosTodos()
}

async function cargarPedidosTodos() {
  const fechaDesde = document.getElementById('filtro-fecha-desde')?.value || ''
  const fechaHasta = document.getElementById('filtro-fecha-hasta')?.value || ''

  const rol = await cargarRolUsuario()
  const clienteFiltro = await getClienteIdFiltro()

  const esCliente = rol === 'cliente'

  let query = db.from('pedidos')
    .select('id, numero, total, estado, etapa, estado_cobro, alerta_vencimiento, fecha_vencimiento_cobro, fecha_pedido, created_at, updated_at, clientes(razon_social), documentos_pedido(tipo, ia_numero)')
    .not('etapa', 'eq', 'cancelado')
    .order('created_at', { ascending: false })
    .limit(200)

  // Admin/vendedor: los pendientes van en su propia pestaña, no en "Todos".
  // El cliente sí ve los suyos pendientes (no tiene pestaña aparte).
  if (!esCliente) query = query.neq('estado', 'pendiente_aprobacion')

  // Filtrado por rol
  if (clienteFiltro) {
    query = query.eq('cliente_id', clienteFiltro)
  } else if (rol === 'vendedor') {
    query = query.eq('vendedor_id', usuarioActual.id)
  }

  if (_filtroClienteId) query = query.eq('cliente_id', _filtroClienteId)
  if (fechaDesde) query = query.gte('fecha_pedido', fechaDesde)
  if (fechaHasta) query = query.lte('fecha_pedido', fechaHasta + 'T23:59:59')

  const { data: todos } = await query
  _pedidosTodosData = todos || []
  aplicarBusquedaPedidos()
}

let _pedidosTodosData = []
// Filtra la lista por N° de pedido, factura o remito
function aplicarBusquedaPedidos() {
  const q = (document.getElementById('buscador-pedidos')?.value || '').trim().toLowerCase()
  let lista = _pedidosTodosData
  if (q) {
    lista = lista.filter(p => {
      if (String(p.numero).toLowerCase().includes(q)) return true
      return (p.documentos_pedido || []).some(d => (d.ia_numero || '').toLowerCase().includes(q))
    })
  }
  renderKanban(lista)
}

// Pedidos pendientes de aprobación (admin/vendedor)
async function cargarPedidosPorAprobar() {
  const rol = await cargarRolUsuario()
  let query = db.from('pedidos')
    .select('id, numero, total, fecha_pedido, created_at, clientes(razon_social)')
    .eq('estado', 'pendiente_aprobacion')
    .order('created_at', { ascending: false })

  if (rol === 'vendedor') query = query.eq('vendedor_id', usuarioActual.id)

  const { data: pendientes } = await query
  const lista = pendientes || []

  // Actualizar badge
  const badge = document.getElementById('pest-aprobar-badge')
  if (badge) {
    badge.textContent = lista.length
    badge.style.display = lista.length > 0 ? 'inline' : 'none'
  }

  // Contar productos por pedido
  const cont = document.getElementById('pedidos-por-aprobar')
  if (!cont) return

  if (lista.length === 0) {
    cont.innerHTML = `<div style="text-align:center;padding:50px 20px;color:var(--color-text-tertiary)">
      <i class="ti ti-circle-check" style="font-size:42px;display:block;margin-bottom:10px;color:#1d9e75"></i>
      <div style="font-size:14px;font-weight:500;color:#085041">No hay pedidos por aprobar</div>
    </div>`
    return
  }

  cont.innerHTML = lista.map(p => `
    <div class="aprobar-card" onclick="abrirPedido('${p.id}')">
      <div class="aprobar-card-top">
        <div>
          <div class="aprobar-card-cli">${p.clientes?.razon_social || '-'}</div>
          <div class="aprobar-card-meta">Pedido #${p.numero} · ${formatFecha(p.fecha_pedido||p.created_at)}</div>
        </div>
        <span class="aprobar-card-badge"><i class="ti ti-clock" aria-hidden="true"></i> Pendiente</span>
      </div>
      <div class="aprobar-card-monto">${fmtM(Number(p.total))}</div>
      <div class="aprobar-card-btns">
        <button onclick="event.stopPropagation(); aprobarPedidoRapido('${p.id}')" class="ac-btn-ok"><i class="ti ti-check"></i> Aprobar</button>
        <button onclick="event.stopPropagation(); rechazarPedido('${p.id}')" class="ac-btn-no"><i class="ti ti-x"></i></button>
      </div>
    </div>`).join('')
}

// Aprobar desde la tarjeta sin entrar al pedido
async function aprobarPedidoRapido(pedidoId) {
  await aprobarPedidoSilencioso(pedidoId)
  await cargarPedidos()
}

// Cambiar entre pestañas
function cambiarPestanaPedidos(cual) {
  const esAprobar = cual === 'aprobar'
  document.getElementById('pest-aprobar')?.classList.toggle('activa', esAprobar)
  document.getElementById('pest-todos')?.classList.toggle('activa', !esAprobar)
  document.getElementById('pedidos-por-aprobar').style.display = esAprobar ? 'block' : 'none'
  document.getElementById('pedidos-todos-wrap').style.display = esAprobar ? 'none' : 'block'
}

function renderKanban(pedidos) {
  const contenedor = document.getElementById('kanban-board')
  if (!contenedor) return

  // Agrupar por etapa
  const grupos = {}
  ETAPAS_KANBAN.forEach(e => grupos[e.id] = [])
  pedidos.forEach(p => {
    const etapa = p.etapa || 'pedido'
    if (grupos[etapa] !== undefined) grupos[etapa].push(p)
    else grupos['pedido'].push(p)
  })

  contenedor.innerHTML = ETAPAS_KANBAN.map(etapa => `
    <div class="kanban-col">
      <div class="kanban-col-header" style="background:${etapa.bg}">
        <i class="ti ${etapa.icono}" style="font-size:14px; color:${etapa.color};" aria-hidden="true"></i>
        <span style="color:${etapa.color}">${etapa.label}</span>
        <span class="kanban-count" style="background:${etapa.color}20; color:${etapa.color}">${grupos[etapa.id].length}</span>
      </div>
      <div class="kanban-cards">
        ${grupos[etapa.id].length === 0
          ? `<div class="kanban-empty">
               <i class="ti ti-inbox" aria-hidden="true"></i>
               <span>Sin pedidos</span>
             </div>`
          : grupos[etapa.id].map(p => renderKanbanCard(p, etapa)).join('')
        }
      </div>
    </div>
  `).join('')
}

// N° de factura y remito del pedido, en formato corto (F 14378 · R 37387)
function numDocsSpans(p) {
  const corto = n => n ? n.split('-').pop().replace(/^0+/, '') : ''
  const docs = p.documentos_pedido || []
  const nf = docs.find(d => d.tipo && d.tipo.startsWith('factura') && d.ia_numero)?.ia_numero
  const nr = docs.find(d => d.tipo === 'remito' && d.ia_numero)?.ia_numero
  const partes = []
  if (nf) partes.push(`<span style="color:var(--color-marca)"><i class="ti ti-file-invoice" style="font-size:12px" aria-hidden="true"></i> F ${corto(nf)}</span>`)
  if (nr) partes.push(`<span style="color:var(--color-marca)"><i class="ti ti-truck-delivery" style="font-size:12px" aria-hidden="true"></i> R ${corto(nr)}</span>`)
  return partes
}
function numDocsCorto(p) {
  const partes = numDocsSpans(p)
  return partes.length ? `<div class="kanban-card-fecha">${partes.join(' · ')}</div>` : ''
}

function renderKanbanCard(p, etapa) {
  const esCobrado = etapa.id === 'cobrado'
  return `
    <div class="kanban-card" style="border-left:3px solid ${etapa.color}"
         onclick="abrirPedido('${p.id}')">
      <div class="kanban-card-num">#${p.numero} · ${p.clientes?.razon_social || '-'}</div>
      <div class="kanban-card-total">$${Number(p.total).toLocaleString('es-AR')}</div>
      ${numDocsCorto(p)}
      <div class="kanban-card-fecha">
        <i class="ti ti-calendar" style="font-size:10px" aria-hidden="true"></i>
        ${formatFechaHora(p.created_at)}
      </div>
      ${p.alerta_vencimiento ? `<div class="kanban-alerta"><i class="ti ti-alert-triangle" aria-hidden="true"></i> Vence pronto</div>` : ''}
      ${esCobrado ? `
        <button class="kanban-pdf-btn" onclick="event.stopPropagation(); descargarPDF('${p.id}')">
          <i class="ti ti-file-download" aria-hidden="true"></i> PDF
        </button>` : ''}
    </div>`
}


// ── DROPDOWN CLIENTE EN PEDIDO ───────────────────
let _clientesPedidoCache = []

async function cargarListaClientesPedido() {
  const { data: clientes } = await db.from('clientes')
    .select('id, razon_social, descuento_pct, bonificacion_pct, condicion_factura, pct_remito, pct_factura, alicuota_iva, activo')
    .eq('activo', true).order('razon_social')
  const deudaMapa = await calcularDeudaPorCliente()
  _clientesPedidoCache = (clientes || []).map(c => ({
    ...c,
    saldo_pendiente: deudaMapa[c.id]?.deuda || 0,
    bloqueado: (deudaMapa[c.id]?.vencida || 0) > 0
  }))
  renderListaClientesPedido(_clientesPedidoCache)
}

async function mostrarDropdownClientes() {
  const el = document.getElementById('resultados-cliente-pedido')
  if (!el) return
  el.style.display = 'block'
  if (_clientesPedidoCache.length === 0) {
    el.innerHTML = '<p style="padding:12px;color:#888;font-size:13px">Cargando...</p>'
    await cargarListaClientesPedido()
  } else {
    renderListaClientesPedido(_clientesPedidoCache)
  }
}

function ocultarDropdownClientes() {
  setTimeout(() => {
    const el = document.getElementById('resultados-cliente-pedido')
    if (el) el.style.display = 'none'
  }, 250)
}

function filtrarListaClientes() {
  const q = document.getElementById('buscar-cliente-pedido')?.value?.toLowerCase() || ''
  const filtrados = q.length === 0 ? _clientesPedidoCache
    : _clientesPedidoCache.filter(c => c.razon_social.toLowerCase().includes(q))
  renderListaClientesPedido(filtrados)
  const el = document.getElementById('resultados-cliente-pedido')
  if (el) el.style.display = 'block'
}

function renderListaClientesPedido(clientes) {
  const el = document.getElementById('resultados-cliente-pedido')
  if (!el) return
  if (!clientes || clientes.length === 0) {
    el.innerHTML = '<p style="padding:12px;color:#888;font-size:13px">No hay clientes</p>'
    return
  }
  el.innerHTML = clientes.map(c => `
    <div onclick="seleccionarClientePedido('${c.id}')"
      style="padding:12px 16px;border-bottom:1px solid #f0f0f0;cursor:pointer;display:flex;justify-content:space-between;align-items:center;"
      onmouseover="this.style.background='#f0f7f4'" onmouseout="this.style.background='white'">
      <div>
        <div style="font-size:14px;font-weight:bold;color:#1a1a1a">${c.razon_social}</div>
        <div style="display:flex;gap:6px;margin-top:3px;flex-wrap:wrap">
          ${c.bloqueado ? '<span style="background:#fee;color:#c00;font-size:11px;padding:1px 7px;border-radius:20px;font-weight:500"><i class="ti ti-alert-triangle" aria-hidden="true"></i> Deuda</span>' : ''}
          ${c.descuento_pct > 0 ? `<span style="background:#e8f5e9;color:#2d6a4f;font-size:11px;padding:1px 7px;border-radius:20px;font-weight:500">Desc. ${c.descuento_pct}%</span>` : ''}
          ${c.bonificacion_pct > 0 ? `<span style="background:#e3f2fd;color:#1565c0;font-size:11px;padding:1px 7px;border-radius:20px;font-weight:500">Bonif. ${c.bonificacion_pct}%</span>` : ''}
        </div>
      </div>
      <span style="color:#ccc;font-size:20px">›</span>
    </div>`).join('')
}

async function seleccionarClientePedido(id) {
  const { data: c } = await db.from('clientes').select('*').eq('id', id).single()
  pedidoActual.cliente = c
  _clientesPedidoCache = []
  await renderizarFormPedido()
}

function cambiarCliente() {
  pedidoActual.cliente = null
  pedidoActual.items = {}
  _clientesPedidoCache = []
  renderizarFormPedido()
}

async function buscarClientePedido() {
  filtrarListaClientes()
}



// ── FILTRO CLIENTE KANBAN ────────────────────────
async function toggleFiltroClientes() {
  const dropdown = document.getElementById('filtro-cliente-dropdown')
  if (!dropdown) return
  const visible = dropdown.style.display !== 'none'
  if (visible) {
    dropdown.style.display = 'none'
    return
  }
  dropdown.style.display = 'block'
  if (_filtroClientesCache.length === 0) {
    document.getElementById('filtro-cliente-lista').innerHTML =
      '<p style="padding:12px;color:#888;font-size:13px">Cargando...</p>'
    const { data } = await db.from('clientes').select('id, razon_social').eq('activo', true).order('razon_social')
    _filtroClientesCache = data || []
  }
  renderFiltroClientes(_filtroClientesCache)
  // Foco en el buscador
  setTimeout(() => document.getElementById('filtro-cliente-buscar')?.focus(), 100)
  // Cerrar al clickear afuera
  setTimeout(() => {
    document.addEventListener('click', cerrarFiltroClientesAfuera, { once: true })
  }, 100)
}

function cerrarFiltroClientesAfuera(e) {
  const dropdown = document.getElementById('filtro-cliente-dropdown')
  const display  = document.getElementById('filtro-cliente-display')
  if (dropdown && !dropdown.contains(e.target) && !display?.contains(e.target)) {
    dropdown.style.display = 'none'
  }
}

function filtrarDropdownClientes() {
  const q = document.getElementById('filtro-cliente-buscar')?.value?.toLowerCase() || ''
  const filtrados = q ? _filtroClientesCache.filter(c => c.razon_social.toLowerCase().includes(q)) : _filtroClientesCache
  renderFiltroClientes(filtrados)
}

function renderFiltroClientes(clientes) {
  const el = document.getElementById('filtro-cliente-lista')
  if (!el) return
  const html = [
    `<div onclick="seleccionarFiltroCliente(null, 'Todos los clientes')"
      style="padding:10px 16px;cursor:pointer;font-size:13px;color:#888;border-bottom:1px solid #f0f0f0;"
      onmouseover="this.style.background='#f9f9f9'" onmouseout="this.style.background='white'">
      <i class="ti ti-search" aria-hidden="true"></i> Todos los clientes
    </div>`,
    ...clientes.map(c => `
      <div onclick="seleccionarFiltroCliente('${c.id}', '${c.razon_social.replace(/'/g, "\'")}')"
        style="padding:10px 16px;cursor:pointer;font-size:14px;font-weight:500;border-bottom:1px solid #f0f0f0;"
        onmouseover="this.style.background='#f0f7f4'" onmouseout="this.style.background='white'">
        ${c.razon_social}
      </div>`)
  ].join('')
  el.innerHTML = html
}

function seleccionarFiltroCliente(id, nombre) {
  _filtroClienteId    = id
  _filtroClienteNombre = nombre
  const label = document.getElementById('filtro-cliente-label')
  if (label) {
    label.textContent = id ? nombre : '🔍 Todos los clientes'
    label.style.color = id ? '#1a1a1a' : '#888'
  }
  document.getElementById('filtro-cliente-dropdown').style.display = 'none'
  cargarPedidos()
}


function limpiarFiltrosPedidos() {
  _filtroClienteId    = null
  _filtroClienteNombre = null
  const label = document.getElementById('filtro-cliente-label')
  if (label) { label.textContent = '🔍 Todos los clientes'; label.style.color = '#888' }
  const d = document.getElementById('filtro-fecha-desde')
  const h = document.getElementById('filtro-fecha-hasta')
  if (d) d.value = ''
  if (h) h.value = ''
  cargarPedidos()
}

// ── MARCAR ENVIADO ───────────────────────────────
async function marcarEnviado(pedidoId) {
  // Pedir la fecha de envío (por defecto hoy; permite cargar entregas pasadas)
  const fechaEnvio = await pedirFecha('¿Cuándo se envió la mercadería?', 'Confirmar envío')
  if (fechaEnvio === null) return  // canceló
  const fechaISO = fechaEnvio.iso

  // Verificar si el pedido ya está en algún envío (para no duplicar)
  const { data: yaEnviado } = await db.from('envio_pedidos').select('id').eq('pedido_id', pedidoId).limit(1)

  if (!yaEnviado || yaEnviado.length === 0) {
    // Crear un envío para este pedido (cada pedido enviado = un envío)
    const { data: ped } = await db.from('pedidos').select('total').eq('id', pedidoId).single()
    const { data: envio, error: envErr } = await db.from('envios').insert({
      estado:        'en_camino',
      fecha_salida:  fechaISO,
      observaciones: null,
      creado_por:    usuarioActual.id,
      total_pedidos: 1,
      total_monto:   Number(ped?.total) || 0
    }).select().single()
    if (envErr) { avisar('Error al crear envío: ' + envErr.message); return }
    await db.from('envio_pedidos').insert({ envio_id: envio.id, pedido_id: pedidoId, estado: 'pendiente' })
  }

  const { error } = await db.from('pedidos').update({
    etapa:         'enviado',
    fecha_enviado: fechaISO,
    enviado_por:   usuarioActual.id,
    updated_at:    new Date().toISOString()
  }).eq('id', pedidoId)
  if (error) { avisar('Error: ' + error.message); return }
  await registrarHistorial(pedidoId, 'estado_cambiado', 'Pedido marcado como enviado')
  await abrirPedido(pedidoId)
}

// Modal reutilizable para pedir una fecha. Devuelve {iso, str} o null si cancela.
function pedirFecha(mensaje, textoConfirmar) {
  return new Promise(resolve => {
    const hoy = new Date().toISOString().split('T')[0]
    const est = _AVISO_ESTILOS.info
    document.getElementById('aviso-icono-wrap').style.background = est.bg
    const ic = document.getElementById('aviso-icono')
    ic.className = 'ti ti-calendar'; ic.style.color = est.color
    document.getElementById('aviso-mensaje').innerHTML = `${mensaje}<br><input type="date" id="aviso-fecha-input" value="${hoy}" max="${hoy}" style="margin-top:10px;width:100%;border:0.5px solid #ccc;border-radius:8px;padding:9px;font-size:14px;box-sizing:border-box">`
    document.getElementById('aviso-botones').innerHTML =
      '<button id="aviso-no" style="flex:1;background:#fff;color:var(--color-text-secondary);border:1px solid var(--color-border-tertiary);border-radius:9px;padding:11px;font-size:14px;cursor:pointer">Cancelar</button>' +
      `<button id="aviso-si" style="flex:1;background:#0d8fd1;color:#fff;border:none;border-radius:9px;padding:11px;font-size:14px;font-weight:600;cursor:pointer">${textoConfirmar || 'Confirmar'}</button>`
    const modal = document.getElementById('modal-aviso')
    modal.style.display = 'flex'
    document.getElementById('aviso-no').onclick = () => { modal.style.display = 'none'; resolve(null) }
    document.getElementById('aviso-si').onclick = () => {
      const val = document.getElementById('aviso-fecha-input').value
      modal.style.display = 'none'
      if (!val) { resolve(null); return }
      const iso = val === hoy ? new Date().toISOString() : new Date(val + 'T12:00:00').toISOString()
      resolve({ iso, str: val })
    }
  })
}

// ── MARCAR RECIBIDO ──────────────────────────────
let _recibidoPedidoId = null
let _recibidoEstado   = null

function marcarRecibido(pedidoId) {
  // El cliente confirma su propia recepción; admin/empresa pueden confirmarla
  // en su nombre cuando el cliente se olvida.
  if (rolUsuarioActual !== 'cliente' && rolUsuarioActual !== 'admin' && rolUsuarioActual !== 'empresa') {
    avisar('No tenés permiso para confirmar la recepción de este pedido.')
    return
  }
  _recibidoPedidoId = pedidoId
  _recibidoEstado   = null
  // Reset modal
  document.getElementById('mr-btn-ok').style.border        = '2px solid #e0e0e0'
  document.getElementById('mr-btn-problema').style.border  = '2px solid #e0e0e0'
  document.getElementById('mr-campo-problema').style.display = 'none'
  document.getElementById('mr-descripcion').value = ''
  document.getElementById('mr-foto').value = ''
  document.getElementById('mr-error').style.display = 'none'
  document.getElementById('mr-btn-confirmar').disabled = true
  const modal = document.getElementById('modal-recibido')
  modal.style.display = 'flex'
  modal.style.alignItems = 'center'
  modal.style.justifyContent = 'center'
}

function seleccionarEstadoRecepcion(estado) {
  _recibidoEstado = estado
  const btnOk     = document.getElementById('mr-btn-ok')
  const btnProb   = document.getElementById('mr-btn-problema')
  const campoProb = document.getElementById('mr-campo-problema')
  const btnConf   = document.getElementById('mr-btn-confirmar')

  if (estado === 'ok') {
    btnOk.style.border    = '2px solid #1d9e75'
    btnOk.style.background = '#e8f5e9'
    btnProb.style.border  = '2px solid #e0e0e0'
    btnProb.style.background = 'white'
    campoProb.style.display  = 'none'
    btnConf.disabled = false
    btnConf.textContent = '✅ Confirmar — Todo en orden'
  } else {
    btnProb.style.border  = '2px solid #ba7517'
    btnProb.style.background = '#faeeda'
    btnOk.style.border    = '2px solid #e0e0e0'
    btnOk.style.background = 'white'
    campoProb.style.display = 'block'
    btnConf.disabled = false
    btnConf.textContent = '⚠️ Confirmar con problema'
  }
}

function cerrarModalRecibido() {
  document.getElementById('modal-recibido').style.display = 'none'
  _recibidoPedidoId = null
  _recibidoEstado   = null
}

async function confirmarRecepcion() {
  if (!_recibidoPedidoId) {
    avisar('Error: no hay pedido seleccionado. Cerrá y reintentá.')
    return
  }
  if (!_recibidoEstado) {
    avisar('Seleccioná si llegó todo en orden o si hubo un problema.')
    return
  }

  const descripcion  = document.getElementById('mr-descripcion').value.trim()
  const foto         = document.getElementById('mr-foto').files[0]

  if (_recibidoEstado === 'problema' && !descripcion) {
    document.getElementById('mr-error').textContent = 'Describí qué pasó con el pedido'
    document.getElementById('mr-error').style.display = 'block'
    return
  }

  const todoOk       = _recibidoEstado === 'ok'
  const pedidoIdCopy = _recibidoPedidoId

  // Cerrar modal de inmediato
  cerrarModalRecibido()

  // Subir foto si hay
  let fotoUrl = null
  if (foto) {
    const ext  = foto.name.split('.').pop()
    const path = `recepcion/${pedidoIdCopy}_${Date.now()}.${ext}`
    const { error: upErr } = await db.storage.from('comprobantes').upload(path, foto, { upsert: true })
    if (!upErr) {
      const { data: ud } = db.storage.from('comprobantes').getPublicUrl(path)
      fotoUrl = ud.publicUrl
    }
  }

  // Actualizar etapa del pedido
  const { data: updData, error: updErr } = await db.from('pedidos')
    .update({ etapa: 'recibido', updated_at: new Date().toISOString() })
    .eq('id', pedidoIdCopy)
    .select()

  if (updErr) {
    console.error('Error update pedido:', updErr)
    avisar('Error al guardar: ' + (updErr.message || JSON.stringify(updErr)))
    return
  }
  // Si no devolvió filas, el update no se aplicó (probablemente por permisos)
  if (!updData || updData.length === 0) {
    avisar('No se pudo confirmar la recepción (permisos). Avisá a la empresa.')
    console.error('Update de pedido no afectó filas — revisar RLS de pedidos para cliente')
    return
  }

  // Registrar en historial con todos los datos
  const porAdmin = rolUsuarioActual === 'admin' || rolUsuarioActual === 'empresa'
  const sufijoAdmin = porAdmin ? ' (confirmada por la empresa)' : ''
  const detalleHistorial = todoOk
    ? `✅ Recepción confirmada — Todo en orden${sufijoAdmin}${fotoUrl ? ` | foto: ${fotoUrl}` : ''}`
    : `⚠️ Problema en recepción: ${descripcion}${sufijoAdmin}${fotoUrl ? ` | foto: ${fotoUrl}` : ''}`

  await db.from('historial_pedido').insert({
    pedido_id:  pedidoIdCopy,
    usuario_id: usuarioActual?.id,
    accion:     todoOk ? 'recepcion_ok' : 'recepcion_problema',
    detalle:    detalleHistorial
  })

  // Si hubo problema → notificar admin y vendedor
  if (!todoOk) {
    const rolRep = await cargarRolUsuario()
    await db.from('notificaciones_admin').insert({
      tipo:              'problema_recepcion',
      titulo:            'Problema en recepción',
      mensaje:           `⚠️ Problema en recepción: ${descripcion}`,
      pedido_id:         pedidoIdCopy,
      leida:             false,
      estado_problema:   'pendiente',
      reportado_por:     usuarioActual?.id,
      reportado_por_rol: rolRep,
      foto_url:          fotoUrl || null
    })

    const { data: ped } = await db.from('pedidos')
      .select('vendedor_id, numero').eq('id', pedidoIdCopy).single()
    if (ped?.vendedor_id) {
      await db.from('notificaciones').insert({
        cliente_id: ped.vendedor_id,
        tipo:       'problema_recepcion',
        titulo:     `⚠️ Problema en Pedido #${ped.numero}`,
        mensaje:    `El cliente reportó un problema al recibir: ${descripcion}`,
        leida:      false
      })
    }
  }

  // Verificar si el envío quedó completamente entregado
  try {
    const { data: vinculos } = await db.from('envio_pedidos')
      .select('envio_id').eq('pedido_id', pedidoIdCopy)

    for (const v of (vinculos || [])) {
      const { data: pedidosEnvio } = await db.from('envio_pedidos')
        .select('pedidos(etapa)').eq('envio_id', v.envio_id)

      const todosRecibidos = pedidosEnvio?.length > 0 &&
        pedidosEnvio.every(pe => pe.pedidos?.etapa === 'recibido')

      if (todosRecibidos) {
        await marcarEnvioCompletado(v.envio_id)
      }

      // Recargar el detalle del envío que estaba abierto
      const detalleEl = document.getElementById(`detalle-envio-${v.envio_id}`)
      if (detalleEl && detalleEl.style.display !== 'none') {
        await cargarPedidosDeEnvio(v.envio_id)
      }
    }
  } catch (e) {
    console.error('Error actualizando envío:', e)
  }

  // Recargar stats y lista completa
  await renderStatsLogistica()
  await renderEnviosPorEstado()
}

// ── GENERAR PDF ──────────────────────────────────
async function descargarPDF(pedidoId) {
  const { data: p } = await db.from('pedidos')
    .select('*, clientes(*)')
    .eq('id', pedidoId).single()
  const { data: items } = await db.from('pedido_items')
    .select('*, productos(descripcion, unidad, tipo_precio, unidades_por_caja)')
    .eq('pedido_id', pedidoId)
  const { data: cobros } = await db.from('cobros')
    .select('*').eq('pedido_id', pedidoId)
  const { data: historial } = await db.from('historial_pedido')
    .select('*').eq('pedido_id', pedidoId).order('created_at')

  const html = generarHTMLPDF(p, items, cobros, historial)

  // Si las librerías no cargaron, caer al método viejo (abrir ventana)
  if (!window.jspdf || !window.html2canvas) {
    const ventana = window.open('', '_blank')
    ventana.document.write(html); ventana.document.close()
    return
  }

  avisar('Generando PDF...', 'info')

  // Renderizar el HTML en un contenedor oculto para capturarlo
  const cont = document.createElement('div')
  cont.style.cssText = 'position:fixed;left:-9999px;top:0;width:780px;background:#fff;'
  // Extraer solo el contenido del body (sin la barra de botones)
  const bodyMatch = html.match(/<body>([\s\S]*?)<\/body>/i)
  let inner = bodyMatch ? bodyMatch[1] : html
  inner = inner.replace(/<div class="no-print"[\s\S]*?<\/script>/i, '')  // sacar barra + script
  const styleMatch = html.match(/<style>([\s\S]*?)<\/style>/i)
  cont.innerHTML = (styleMatch ? '<style>' + styleMatch[1] + '</style>' : '') + inner
  document.body.appendChild(cont)

  try {
    const canvas = await html2canvas(cont, { scale: 2, backgroundColor: '#ffffff', useCORS: true })
    const { jsPDF } = window.jspdf
    const pdf = new jsPDF('p', 'mm', 'a4')
    const pw = pdf.internal.pageSize.getWidth()
    const ph = pdf.internal.pageSize.getHeight()
    const imgW = pw
    const imgH = (canvas.height * imgW) / canvas.width
    let heightLeft = imgH, position = 0
    const imgData = canvas.toDataURL('image/jpeg', 0.92)
    pdf.addImage(imgData, 'JPEG', 0, position, imgW, imgH)
    heightLeft -= ph
    while (heightLeft > 0) {
      position -= ph
      pdf.addPage()
      pdf.addImage(imgData, 'JPEG', 0, position, imgW, imgH)
      heightLeft -= ph
    }

    const nombre = `Pedido-${p.numero}-La-Cabana.pdf`
    const blob = pdf.output('blob')
    const file = new File([blob], nombre, { type: 'application/pdf' })

    document.getElementById('modal-aviso').style.display = 'none'  // cerrar "Generando..."

    // Intentar compartir el archivo (celular). Si no se puede, descargarlo.
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: `Pedido #${p.numero}`, text: `Pedido #${p.numero} — La Cabaña Cooperativa` })
      } catch (e) { /* usuario canceló */ }
    } else {
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url; a.download = nombre; a.click()
      URL.revokeObjectURL(url)
    }
  } catch (e) {
    avisar('No se pudo generar el PDF: ' + e.message)
  } finally {
    document.body.removeChild(cont)
  }
}

function generarHTMLPDF(p, items, cobros, historial) {
  const cliente = p.clientes

  // Reconstruir desglose fiscal a partir de lo guardado
  const subtotal = Number(p.subtotal || 0)
  const descuento = Number(p.descuento || 0)
  const ivaTotal = Number(p.iva_total || 0)
  const ivaRG = Number(p.iva_rg || 0)
  const neto = subtotal - descuento
  const parteFacturada = ivaTotal > 0 ? ivaTotal / 0.21 : 0
  const parteRemito = Math.max(neto - parteFacturada, 0)
  const totalKg = (items || []).reduce((s, i) => s + (Number(i.kg) || 0), 0)
  // Bonificación en producto (kg extra a entregar)
  const bonifPct = Number(cliente?.bonificacion_pct) || 0
  const kgBonif = totalKg * (bonifPct / 100)
  const kgEntregar = totalKg + kgBonif

  const filaItem = (i) => {
    const pr = i.productos || {}
    const t = pr.tipo_precio || 'por_unidad'
    const uxc = Number(pr.unidades_por_caja) || 0
    const kg = Number(i.kg) || 0
    let detalle = ''
    if ((t === 'por_kg' || t === 'por_unidad_caja') && uxc > 0) {
      const tot = Number(i.cantidad) * uxc
      const nu = t === 'por_kg' ? 'paq' : 'potes'
      detalle = `${tot} ${nu}${kg > 0 ? ' · ' + kg.toFixed(1) + ' kg' : ''}`
    } else if (kg > 0) { detalle = `${kg.toFixed(1)} kg` }
    return `<tr>
      <td><b>${pr.descripcion || '-'}</b>${detalle ? `<br><span class="det">${detalle}</span>` : ''}</td>
      <td class="c">${i.cantidad} ${pr.unidad || ''}</td>
      <td class="r">$${Number(i.precio_unitario).toLocaleString('es-AR')}</td>
      <td class="r">$${Number(i.subtotal).toLocaleString('es-AR')}</td>
    </tr>`
  }

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>Pedido #${p.numero} — La Cabaña</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #222; margin: 0; padding: 32px; max-width: 780px; margin: 0 auto; font-size: 13px; }
    .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #0d8fd1; padding-bottom: 16px; margin-bottom: 22px; }
    .head-left h1 { font-size: 20px; color: #0c447c; margin: 0 0 2px; }
    .head-left .coop { font-size: 12px; color: #666; }
    .head-right { text-align: right; }
    .head-right .ped-num { font-size: 22px; font-weight: bold; color: #0d8fd1; }
    .head-right .ped-fecha { font-size: 11px; color: #888; margin-top: 2px; }
    .grid2 { display: flex; gap: 24px; margin-bottom: 22px; }
    .box { flex: 1; background: #f7f9fb; border-radius: 8px; padding: 14px 16px; }
    .box-titulo { font-size: 10px; font-weight: bold; color: #0d8fd1; letter-spacing: 1px; text-transform: uppercase; margin-bottom: 8px; }
    .box .fila { display: flex; justify-content: space-between; padding: 3px 0; font-size: 12px; }
    .box .fila span:first-child { color: #888; }
    .seccion-titulo { font-size: 11px; font-weight: bold; color: #0c447c; letter-spacing: 1px; text-transform: uppercase; margin: 22px 0 10px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    thead { display: table-header-group; }
    tr { page-break-inside: avoid; }
    th { background: #0d8fd1; color: #fff; padding: 9px 10px; text-align: left; font-size: 11px; }
    th.r, td.r { text-align: right; }
    th.c, td.c { text-align: center; }
    td { padding: 9px 10px; border-bottom: 1px solid #eee; vertical-align: top; }
    td .det { color: #999; font-size: 10px; }
    tbody tr:nth-child(even) { background: #f7f9fb; }
    .fiscal { margin-top: 8px; margin-left: auto; width: 320px; }
    .fiscal .fila { display: flex; justify-content: space-between; padding: 5px 0; font-size: 12px; border-bottom: 1px solid #f0f0f0; }
    .fiscal .fila span:first-child { color: #666; }
    .fiscal .total { font-size: 16px; font-weight: bold; color: #0c447c; border-top: 2px solid #0d8fd1; border-bottom: none; padding-top: 8px; margin-top: 4px; }
    .cobros .fila { display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid #f0f0f0; font-size: 12px; }
    .vacio { color: #999; font-size: 12px; font-style: italic; }
    .footer { margin-top: 30px; padding-top: 14px; border-top: 1px solid #eee; font-size: 10px; color: #aaa; text-align: center; }
    @media print { body { padding: 12px; } .no-print { display: none !important; } .box { background: #f7f9fb !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; } th { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
  </style>
</head>
<body>
  <div class="no-print" style="position:sticky;top:0;background:#0d8fd1;padding:12px 16px;display:flex;gap:10px;justify-content:center;margin:-32px -32px 24px;z-index:100;">
    <button onclick="compartirPedido()" style="background:#fff;color:#0d8fd1;border:none;border-radius:8px;padding:11px 20px;font-size:14px;font-weight:600;cursor:pointer;">📲 Compartir / Enviar</button>
    <button onclick="window.print()" style="background:rgba(255,255,255,0.2);color:#fff;border:1px solid #fff;border-radius:8px;padding:11px 20px;font-size:14px;font-weight:600;cursor:pointer;">🖨️ Imprimir / Guardar</button>
  </div>
  <script>
    async function compartirPedido() {
      const titulo = document.title || 'Pedido - La Cabaña';
      if (navigator.share) {
        try { await navigator.share({ title: titulo, text: titulo + ' — La Cabaña Cooperativa de Trabajo' }); }
        catch (e) {}
      } else {
        alert('Guardá el PDF con "Imprimir / Guardar" y adjuntalo por WhatsApp o mail.');
        window.print();
      }
    }
  </script>
  <div class="head">
    <div class="head-left">
      <h1>La Cabaña</h1>
      <div class="coop">Cooperativa de Trabajo</div>
    </div>
    <div class="head-right">
      <div class="ped-num">Pedido #${p.numero}</div>
      <div class="ped-fecha">${formatFecha(p.fecha_pedido || p.created_at)}</div>
    </div>
  </div>

  <div class="grid2">
    <div class="box">
      <div class="box-titulo">Cliente</div>
      <div class="fila"><span>Razón social</span><span><b>${cliente?.razon_social || '-'}</b></span></div>
      <div class="fila"><span>CUIT</span><span>${cliente?.cuit || '-'}</span></div>
      <div class="fila"><span>Condición IVA</span><span>${cliente?.condicion_iva?.replace(/_/g,' ') || '-'}</span></div>
      ${cliente?.direccion ? `<div class="fila"><span>Dirección</span><span>${cliente.direccion}</span></div>` : ''}
      ${cliente?.localidad ? `<div class="fila"><span>Localidad</span><span>${cliente.localidad}${cliente.provincia ? ', ' + cliente.provincia : ''}</span></div>` : ''}
    </div>
    <div class="box">
      <div class="box-titulo">Facturación</div>
      <div class="fila"><span>Modalidad</span><span>${labelFacturacion(cliente?.condicion_factura, cliente?.pct_remito, cliente?.pct_factura)}</span></div>
      <div class="fila"><span>Vencimiento</span><span>${p.fecha_vencimiento_cobro ? formatFecha(p.fecha_vencimiento_cobro) : '-'}</span></div>
      <div class="fila"><span>Total kg</span><span>${totalKg.toFixed(1)} kg</span></div>
    </div>
  </div>

  <div class="seccion-titulo">Productos</div>
  <table>
    <thead><tr><th>Producto</th><th class="c">Cantidad</th><th class="r">Precio unit.</th><th class="r">Subtotal</th></tr></thead>
    <tbody>
      ${items?.map(filaItem).join('') || '<tr><td colspan="4" class="vacio">Sin productos</td></tr>'}
    </tbody>
  </table>

  ${bonifPct > 0 && totalKg > 0 ? `
  <div style="margin-top:12px;background:#eef7f1;border:1px solid #cbe8d7;border-radius:8px;padding:12px 16px;max-width:340px;">
    <div style="font-weight:bold;color:#1d9e75;font-size:12px;margin-bottom:6px;">BONIFICACIÓN ${bonifPct}% EN PRODUCTO</div>
    <div style="display:flex;justify-content:space-between;font-size:12px;padding:2px 0;"><span>Pedido</span><span>${totalKg.toFixed(1)} kg</span></div>
    <div style="display:flex;justify-content:space-between;font-size:12px;padding:2px 0;color:#1d9e75;"><span>Bonificación</span><span>+ ${kgBonif.toFixed(1)} kg</span></div>
    <div style="display:flex;justify-content:space-between;font-size:13px;padding:4px 0 0;font-weight:bold;border-top:1px solid #cbe8d7;margin-top:3px;"><span>Entregar total</span><span>${kgEntregar.toFixed(1)} kg</span></div>
  </div>` : ''}

  <div class="fiscal">
    <div class="fila"><span>Subtotal</span><span>$${subtotal.toLocaleString('es-AR')}</span></div>
    ${descuento > 0 ? `<div class="fila"><span>Descuento</span><span>- $${descuento.toLocaleString('es-AR')}</span></div><div class="fila"><span>Neto</span><span>$${neto.toLocaleString('es-AR')}</span></div>` : ''}
    ${parteRemito > 0 ? `<div class="fila"><span>Parte Remito</span><span>$${Math.round(parteRemito).toLocaleString('es-AR')}</span></div>` : ''}
    ${parteFacturada > 0 ? `<div class="fila"><span>Parte Factura</span><span>$${Math.round(parteFacturada).toLocaleString('es-AR')}</span></div>` : ''}
    ${ivaTotal > 0 ? `<div class="fila"><span>IVA 21% s/factura</span><span>$${ivaTotal.toLocaleString('es-AR')}</span></div>` : ''}
    ${ivaRG > 0 ? `<div class="fila"><span>IVA RG-5329 3% s/factura</span><span>$${ivaRG.toLocaleString('es-AR')}</span></div>` : ''}
    <div class="fila total"><span>TOTAL</span><span>$${Number(p.total).toLocaleString('es-AR')}</span></div>
  </div>

  <div class="seccion-titulo">Cobros recibidos</div>
  <div class="cobros">
    ${cobros?.length ? cobros.map(c => `
      <div class="fila">
        <span>${labelMedio(c.medio_pago)}</span>
        <span>$${Number(c.monto).toLocaleString('es-AR')} · ${formatFecha(c.created_at)}</span>
      </div>`).join('') : '<p class="vacio">Sin cobros registrados</p>'}
  </div>

  <div class="footer">La Cabaña — Cooperativa de Trabajo · Documento generado el ${new Date().toLocaleString('es-AR')}</div>
</body>
</html>`
}


// ================================================
// LA CABAÑA — Módulo de Creación de Pedidos
// Agregar al final de app.js
// ================================================

let pedidoActual = {
  cliente: null,
  items: {},      // { producto_id: { producto, cantidad, unidad_venta } }
  borrador_id: null
}

// ── ABRIR FORMULARIO DE PEDIDO ───────────────────
async function nuevoPedido() {
  const rol = await cargarRolUsuario()
  pedidoActual = { cliente: null, items: {}, borrador_id: null }

  // Si es cliente, cargar su ficha automáticamente
  if (rol === 'cliente') {
    // Asegurar que tenemos el cliente_id (puede no estar cargado aún)
    let cid = clienteIdUsuario
    if (!cid) {
      const { data: perfil } = await db.from('perfiles').select('cliente_id').eq('id', usuarioActual.id).single()
      cid = perfil?.cliente_id || null
      clienteIdUsuario = cid
    }
    if (cid) {
      const { data: cli } = await db.from('clientes').select('*').eq('id', cid).single()
      if (cli) pedidoActual.cliente = cli
    }
    if (!pedidoActual.cliente) {
      avisar('No se encontró tu cuenta de cliente. Avisá a la empresa para que la configure.')
      return
    }
  }

  mostrarVistaPedidos('nuevo')
  await renderizarFormPedido()
}

async function renderizarFormPedido() {
  const rol = await cargarRolUsuario()
  const el  = document.getElementById('contenido-nuevo-pedido')

  // Selector de cliente (solo para vendedor/admin)
  const selectorCliente = rol !== 'cliente' ? `
    <div class="pedido-selector-cliente">
      <div class="form-seccion">CLIENTE</div>
      ${pedidoActual.cliente
        ? `<div class="cliente-seleccionado">
            <span>${pedidoActual.cliente.razon_social}</span>
            <button class="btn-cambiar" onclick="cambiarCliente()">Cambiar</button>
           </div>`
        : `<div class="buscador-box" style="position:relative">
            <input type="search" id="buscar-cliente-pedido"
              placeholder="▼ Tocá para ver clientes..."
              oninput="filtrarListaClientes()"
              onclick="mostrarDropdownClientes()"
              onfocus="mostrarDropdownClientes()"
              onblur="ocultarDropdownClientes()"
              autocomplete="new-password"
              autocorrect="off"
              spellcheck="false"
              class="buscador-input"
              style="cursor:pointer">
            <div id="resultados-cliente-pedido"
              style="display:none;position:absolute;top:calc(100% + 4px);left:0;right:0;
                z-index:999;background:white;border:1px solid #ddd;border-radius:10px;
                box-shadow:0 8px 24px rgba(0,0,0,0.2);max-height:300px;overflow-y:auto;">
            </div>
           </div>`
      }
      ${pedidoActual.cliente ? renderCondicionesCliente() : ''}
    </div>` : renderCondicionesCliente()

  el.innerHTML = `
    ${selectorCliente}
    <div class="form-seccion" style="margin-top:20px">PRODUCTOS</div>
    <div class="tabs-categorias" id="tabs-cats"></div>
    <div id="catalogo-pedido"></div>
  `

  await cargarCatalogoPedido()
  actualizarBarraTotal()
}

function renderCondicionesCliente() {
  const c = pedidoActual.cliente
  if (!c) return ''
  return `
    <div class="condiciones-cliente">
      ${c.descuento_pct > 0 ? `<span class="badge badge-verde">Descuento ${c.descuento_pct}%</span>` : ''}
      ${c.bonificacion_pct > 0 ? `<span class="badge badge-azul">Bonif. ${c.bonificacion_pct}%</span>` : ''}
      <span class="badge badge-gris">${labelFacturacion(c.condicion_factura, c.pct_remito, c.pct_factura)}</span>
      <span class="badge badge-gris">IVA ${c.alicuota_iva}%</span>
      ${c.bloqueado ? `<span class="badge badge-rojo"><i class="ti ti-alert-triangle" aria-hidden="true"></i> BLOQUEADO</span>` : ''}
    </div>
    ${c.bloqueado ? `<div class="alerta-box"><i class="ti ti-alert-triangle" aria-hidden="true"></i> Este cliente tiene deuda vencida de $${Number(c.saldo_pendiente).toLocaleString('es-AR')}. Podés continuar igual.</div>` : ''}
  `
}

async function buscarClientePedido() {
  const q = document.getElementById('buscar-cliente-pedido').value.toLowerCase()
  if (q.length < 2) { document.getElementById('resultados-cliente-pedido').innerHTML = ''; return }

  const { data: clientes } = await db.from('clientes')
    .select('id, razon_social, descuento_pct, bonificacion_pct, condicion_factura, pct_remito, pct_factura, alicuota_iva, activo')
    .ilike('razon_social', `%${q}%`).eq('activo', true).limit(8)

  const deudaMapa = await calcularDeudaPorCliente()
  const clientesConDeuda = (clientes || []).map(c => ({
    ...c,
    saldo_pendiente: deudaMapa[c.id]?.deuda || 0,
    bloqueado: (deudaMapa[c.id]?.vencida || 0) > 0
  }))

  document.getElementById('resultados-cliente-pedido').innerHTML = clientesConDeuda.map(c => `
    <div class="resultado-cliente" onclick="seleccionarClientePedido('${c.id}')">
      <span>${c.razon_social}</span>
      ${c.bloqueado ? '<span class="badge badge-rojo"><i class="ti ti-alert-triangle" aria-hidden="true"></i></span>' : ''}
      ${c.descuento_pct > 0 ? `<span class="badge badge-verde">${c.descuento_pct}%</span>` : ''}
    </div>`).join('') || '<p class="vacio">No encontrado</p>'
}

async function seleccionarClientePedido(id) {
  const { data: c } = await db.from('clientes').select('*').eq('id', id).single()
  const deudaMapa = await calcularDeudaPorCliente(id)
  c.saldo_pendiente = deudaMapa[id]?.deuda || 0
  c.bloqueado = (deudaMapa[id]?.vencida || 0) > 0
  pedidoActual.cliente = c
  await renderizarFormPedido()
}

function cambiarCliente() {
  pedidoActual.cliente = null
  pedidoActual.items   = {}
  renderizarFormPedido()
}

// ── CATÁLOGO DE PRODUCTOS ────────────────────────
async function cargarCatalogoPedido() {
  const { data: cats }  = await db.from('categorias').select('*').order('orden')
  const { data: prods } = await db.from('productos')
    .select('*, categorias(nombre)').eq('activo', true).order('descripcion')

  if (!prods) return

  // Tabs de categorías
  const tabsEl = document.getElementById('tabs-cats')
  tabsEl.innerHTML = `
    <button class="tab-cat activo" onclick="filtrarCatPedido('todos', this)">Todos</button>
    ${cats?.map(c => `<button class="tab-cat" onclick="filtrarCatPedido('${c.id}', this)">${c.nombre}</button>`).join('')}
  `

  // Guardar productos para filtrar
  window._productosPedido = prods
  renderCatalogoPedido(prods)
}

function filtrarCatPedido(catId, btn) {
  document.querySelectorAll('.tab-cat').forEach(b => b.classList.remove('activo'))
  btn.classList.add('activo')
  const prods = catId === 'todos'
    ? window._productosPedido
    : window._productosPedido.filter(p => p.categoria_id === catId)
  renderCatalogoPedido(prods)
}

function renderCatalogoPedido(prods) {
  const descuento = pedidoActual.cliente?.descuento_pct || 0
  const el = document.getElementById('catalogo-pedido')

  el.innerHTML = prods.map(p => {
    const tipo = p.tipo_precio || 'por_unidad'
    const item = pedidoActual.items[p.id]
    const cant = item?.cantidad || 0

    // Precio por unidad de venta (caja o unidad) y kg por unidad de venta
    let precioUnidadVenta = 0, kgUnidadVenta = 0, unidadVenta = '', precioBaseTxt = ''
    if (tipo === 'por_kg') {
      precioUnidadVenta = (Number(p.kg_por_caja)||0) * Number(p.precio_por_kg||0)
      kgUnidadVenta = Number(p.kg_por_caja)||0
      unidadVenta = 'caja'
      precioBaseTxt = `$${Number(p.precio_por_kg).toLocaleString('es-AR')}/kg`
    } else if (tipo === 'por_unidad_caja') {
      precioUnidadVenta = (Number(p.unidades_por_caja)||1) * Number(p.precio_1||0)
      kgUnidadVenta = Number(p.kg_por_caja)||0
      unidadVenta = 'caja'
      precioBaseTxt = `$${Number(p.precio_1).toLocaleString('es-AR')}/${p.unidad||'unidad'}`
    } else {
      precioUnidadVenta = Number(p.precio_1||0)
      kgUnidadVenta = Number(p.kg_por_unidad)||0
      unidadVenta = p.unidad || 'unidad'
      precioBaseTxt = ''
    }

    const precioDesc = precioUnidadVenta * (1 - descuento / 100)
    const kgTotal = cant * kgUnidadVenta

    return `
      <div class="producto-pedido-card" id="card-${p.id}">
        <div class="prod-pedido-info">
          <div class="prod-pedido-nombre">${p.descripcion}</div>
          <div class="prod-pedido-precios">
            ${precioBaseTxt ? `<span>${precioBaseTxt}</span><span class="sep">•</span>` : ''}
            <span class="precio-dest">$${Number(precioDesc).toLocaleString('es-AR')}/${unidadVenta}</span>
            ${descuento > 0 ? `<span class="badge badge-verde">-${descuento}%</span>` : ''}
            ${kgUnidadVenta > 0 ? `<span class="sep">•</span><span style="color:#888">${kgUnidadVenta} kg/${unidadVenta}</span>` : ''}
          </div>
        </div>
        <div class="prod-pedido-controles">
          <div class="control-cantidad">
            <span class="control-label">${unidadVenta === 'caja' ? 'Cajas' : (unidadVenta.charAt(0).toUpperCase()+unidadVenta.slice(1)+'s')}</span>
            <div class="cantidad-btns">
              <button onclick="cambiarCantidad('${p.id}', -1)" class="btn-cant">−</button>
              <input type="number" value="${cant}" min="0"
                onchange="setCantidad('${p.id}', this.value)"
                class="input-cant">
              <button onclick="cambiarCantidad('${p.id}', 1)" class="btn-cant">+</button>
            </div>
            ${kgTotal > 0 ? `<span class="control-kg" id="kg-${p.id}" style="font-size:11px;color:#0a6ca0;font-weight:600;margin-top:3px">${kgTotal.toFixed(1)} kg</span>` : `<span class="control-kg" id="kg-${p.id}" style="font-size:11px;color:#888;margin-top:3px"></span>`}
          </div>
        </div>
      </div>`
  }).join('')
}

function cambiarCantidad(prodId, delta) {
  const prod = window._productosPedido.find(p => p.id === prodId)
  if (!prod) return
  if (!pedidoActual.items[prodId]) {
    pedidoActual.items[prodId] = { producto: prod, cantidad: 0 }
  }
  pedidoActual.items[prodId].cantidad = Math.max(0, (pedidoActual.items[prodId].cantidad || 0) + delta)
  if (pedidoActual.items[prodId].cantidad === 0) delete pedidoActual.items[prodId]

  _actualizarCardCantidad(prodId)
  actualizarBarraTotal()
}

function setCantidad(prodId, valor) {
  const prod = window._productosPedido.find(p => p.id === prodId)
  if (!prod) return
  if (!pedidoActual.items[prodId]) {
    pedidoActual.items[prodId] = { producto: prod, cantidad: 0 }
  }
  pedidoActual.items[prodId].cantidad = Math.max(0, parseFloat(valor) || 0)
  if (pedidoActual.items[prodId].cantidad === 0) delete pedidoActual.items[prodId]

  _actualizarCardCantidad(prodId)
  actualizarBarraTotal()
}

// Actualiza el input y el texto de kg de una tarjeta
function _actualizarCardCantidad(prodId) {
  const prod = window._productosPedido.find(p => p.id === prodId)
  const card = document.getElementById(`card-${prodId}`)
  if (!card || !prod) return
  const cant = pedidoActual.items[prodId]?.cantidad || 0
  const input = card.querySelector('.input-cant')
  if (input) input.value = cant
  // kg
  const tipo = prod.tipo_precio || 'por_unidad'
  let kgUnidadVenta = (tipo === 'por_unidad') ? (Number(prod.kg_por_unidad)||0) : (Number(prod.kg_por_caja)||0)
  const kgEl = document.getElementById('kg-' + prodId)
  if (kgEl) {
    const kgTotal = cant * kgUnidadVenta
    kgEl.textContent = kgTotal > 0 ? `${kgTotal.toFixed(1)} kg` : ''
    kgEl.style.color = kgTotal > 0 ? '#0a6ca0' : '#888'
  }
}

// ── BARRA DE TOTAL FLOTANTE ──────────────────────
function actualizarBarraTotal() {
  const totales = calcularTotales()
  const barra   = document.getElementById('barra-total-pedido')
  if (!barra) return
  const cant = Object.keys(pedidoActual.items).length
  barra.innerHTML = `
    <div class="barra-total-info">
      <span>${cant} producto${cant !== 1 ? 's' : ''}</span>
      <span class="sep">•</span>
      <span>${totales.totalKg.toFixed(1)} kg</span>
      <span class="sep">•</span>
      <span class="barra-monto">$${totales.neto.toLocaleString('es-AR')}</span>
    </div>
    <button class="btn-ver-resumen ${cant === 0 ? 'disabled' : ''}"
      onclick="${cant > 0 ? 'mostrarResumenPedido()' : ''}"
      ${cant === 0 ? 'disabled' : ''}>
      Ver resumen →
    </button>
  `
}

// ── CÁLCULO DE TOTALES ───────────────────────────
// Lógica de precio/kg por tipo:
//  - por_kg:          se pide en CAJAS. precio = cajas × kg_por_caja × precio_por_kg. kg = cajas × kg_por_caja
//  - por_unidad_caja: se pide en CAJAS. precio = cajas × unidades_por_caja × precio_1 (precio por pote). kg = cajas × kg_por_caja
//  - por_unidad:      se pide en UNIDADES. precio = unidades × precio_1. kg = unidades × kg_por_unidad
// Devuelve el texto "X cajas (Y potes · Z kg)" para un item guardado (con datos del producto)
function textoCantidadItem(item) {
  const cant = Number(item.cantidad) || 0
  const prod = item.productos || {}
  const tipo = prod.tipo_precio || 'por_unidad'
  const uxc  = Number(prod.unidades_por_caja) || 0
  const kg   = Number(item.kg) || 0

  let label = '', extra = ''
  if (tipo === 'por_kg' || tipo === 'por_unidad_caja') {
    label = cant === 1 ? 'caja' : 'cajas'
    const totalUnid = cant * uxc
    const nombreU = tipo === 'por_kg' ? 'paquetes' : 'potes'
    if (totalUnid > 0 && kg > 0) extra = `${totalUnid} ${nombreU} · ${kg.toFixed(1)} kg`
    else if (kg > 0) extra = `${kg.toFixed(1)} kg`
  } else {
    label = (prod.unidad || 'unidad') + (cant === 1 ? '' : 's')
    if (kg > 0) extra = `${kg.toFixed(1)} kg`
  }
  return `${cant} ${label}${extra ? `<br><small style="color:#888;font-size:11px">${extra}</small>` : ''}`
}

function calcularTotales() {
  const cliente   = pedidoActual.cliente
  const descuento = cliente?.descuento_pct || 0
  const bonif     = cliente?.bonificacion_pct || 0
  const iva       = cliente?.alicuota_iva || 21
  const factura   = cliente?.condicion_factura || 'todo_factura'
  const pctRemito = cliente?.pct_remito || 0
  const pctFact   = cliente?.pct_factura || 100

  let subtotal = 0
  let totalKg  = 0
  const lineas = []

  Object.values(pedidoActual.items).forEach(item => {
    const p   = item.producto
    const cant = item.cantidad || 0   // cantidad en la unidad de venta (cajas o unidades)
    if (cant === 0) return

    const tipo = p.tipo_precio || 'por_unidad'
    let lineaSubtotal = 0
    let lineaKg = 0
    let unidadLabel = ''
    let unidadesTotales = 0   // paquetes/potes totales
    let nombreUnidad = ''     // "paquetes" o "potes"

    if (tipo === 'por_kg') {
      // Manteca: cajas × kg_por_caja × precio_por_kg
      const kgCaja = Number(p.kg_por_caja) || 0
      lineaSubtotal = cant * kgCaja * Number(p.precio_por_kg || 0)
      lineaKg = cant * kgCaja
      unidadLabel = cant === 1 ? 'caja' : 'cajas'
      unidadesTotales = cant * (Number(p.unidades_por_caja) || 0)
      nombreUnidad = 'paquetes'
    } else if (tipo === 'por_unidad_caja') {
      // Crema en pote: cajas × potes_por_caja × precio_por_pote (precio_1)
      const uxc = Number(p.unidades_por_caja) || 1
      lineaSubtotal = cant * uxc * Number(p.precio_1 || 0)
      lineaKg = cant * (Number(p.kg_por_caja) || 0)
      unidadLabel = cant === 1 ? 'caja' : 'cajas'
      unidadesTotales = cant * uxc
      nombreUnidad = 'potes'
    } else {
      // Suelto: unidades × precio_1
      lineaSubtotal = cant * Number(p.precio_1 || 0)
      lineaKg = cant * (Number(p.kg_por_unidad) || 0)
      unidadLabel = cant === 1 ? (p.unidad || 'unidad') : (p.unidad || 'unidad') + 's'
      unidadesTotales = 0  // sueltos no tienen sub-unidades
      nombreUnidad = ''
    }

    subtotal += lineaSubtotal
    totalKg  += lineaKg

    lineas.push({
      descripcion: p.descripcion,
      cantidad: cant,
      unidad: unidadLabel,
      precioUnitario: lineaSubtotal / cant,  // precio por caja/unidad (para mostrar)
      subtotal: lineaSubtotal,
      kg: lineaKg,
      unidadesTotales: unidadesTotales,
      nombreUnidad: nombreUnidad
    })
  })

  const descuentoMonto = subtotal * (descuento / 100)
  const neto           = subtotal - descuentoMonto

  // Bonificación en PRODUCTO: el cliente paga por lo pedido pero recibe un % extra de mercadería.
  // Ej: pide 2000 kg con 10% de bonif → se le entregan 2200 kg (200 de regalo).
  const kgBonificados = totalKg * (bonif / 100)
  const kgAEntregar   = totalKg + kgBonificados
  // También por línea, para el detalle
  lineas.forEach(l => {
    l.kgBonif = (l.kg || 0) * (bonif / 100)
    l.kgEntregar = (l.kg || 0) + l.kgBonif
    l.unidadesBonif = (l.unidadesTotales || 0) * (bonif / 100)
    l.unidadesEntregar = (l.unidadesTotales || 0) + l.unidadesBonif
  })

  let montoRemito  = 0
  let montoFactura = 0
  let ivaTotal     = 0
  let ivaRG        = 0   // IVA RG-5329: 3% sobre la parte facturada

  if (factura === 'todo_remito') {
    montoRemito = neto
  } else if (factura === 'todo_factura') {
    montoFactura = neto
    ivaTotal     = neto * (iva / 100)
    ivaRG        = neto * 0.03
  } else if (factura === 'mixto') {
    montoRemito  = neto * (pctRemito / 100)
    montoFactura = neto * (pctFact / 100)
    ivaTotal     = montoFactura * (iva / 100)
    ivaRG        = montoFactura * 0.03
  }

  const total = neto + ivaTotal + ivaRG

  let bonifDetalle = ''
  if (bonif > 0) bonifDetalle = `${bonif}% de mercadería extra`

  return { subtotal, descuentoMonto, neto, montoRemito, montoFactura, ivaTotal, ivaRG, total, totalKg, lineas, bonifDetalle, bonif, kgBonificados, kgAEntregar, iva, factura, pctRemito, pctFact }
}

// ── RESUMEN DEL PEDIDO ───────────────────────────
function mostrarResumenPedido() {
  if (!pedidoActual.cliente) { avisar('Seleccioná un cliente primero'); return }
  const t  = calcularTotales()
  const el = document.getElementById('contenido-resumen-pedido')

  el.innerHTML = `
    <div class="form-card">
      <div class="form-seccion">CLIENTE</div>
      <div class="ficha-fila"><span>Cliente</span><span>${pedidoActual.cliente.razon_social}</span></div>

      <div class="form-seccion">DETALLE DE PRODUCTOS</div>
      <table class="tabla">
        <thead><tr><th>Producto</th><th>Cant.</th><th>Precio</th><th>Subtotal</th></tr></thead>
        <tbody>
          ${t.lineas.map(l => `<tr>
            <td>${l.descripcion}</td>
            <td>${l.cantidad} ${l.unidad}${l.unidadesTotales > 0 ? `<br><small style="color:#888;font-size:11px">${l.unidadesTotales} ${l.nombreUnidad} · ${l.kg.toFixed(1)} kg</small>` : (l.kg > 0 ? `<br><small style="color:#888;font-size:11px">${l.kg.toFixed(1)} kg</small>` : '')}</td>
            <td>$${Number(l.precioUnitario).toLocaleString('es-AR')}</td>
            <td>$${Number(l.subtotal).toLocaleString('es-AR')}</td>
          </tr>`).join('')}
        </tbody>
      </table>

      <div class="form-seccion">RESUMEN FISCAL</div>
      <div class="resumen-fiscal">
        <div class="fiscal-fila"><span>Total kg:</span><span><b>${t.totalKg.toFixed(1)} kg</b></span></div>
        <div class="fiscal-fila"><span>Subtotal sin IVA:</span><span>$${Number(t.subtotal).toLocaleString('es-AR')}</span></div>
        ${t.descuentoMonto > 0 ? `<div class="fiscal-fila descuento-fila"><span>Descuento ${pedidoActual.cliente.descuento_pct}%:</span><span>- $${Number(t.descuentoMonto).toLocaleString('es-AR')}</span></div>` : ''}
        <div class="fiscal-fila"><span>Neto:</span><span>$${Number(t.neto).toLocaleString('es-AR')}</span></div>
        <div class="fiscal-separador"></div>
        ${t.factura === 'mixto' ? `
          <div class="fiscal-fila"><span>Remito (${t.pctRemito}%):</span><span>$${Number(t.montoRemito).toLocaleString('es-AR')}</span></div>
          <div class="fiscal-fila"><span>Factura (${t.pctFact}%):</span><span>$${Number(t.montoFactura).toLocaleString('es-AR')}</span></div>
          <div class="fiscal-fila"><span>IVA ${t.iva}% s/factura:</span><span>$${Number(t.ivaTotal).toLocaleString('es-AR')}</span></div>
          <div class="fiscal-fila"><span>IVA RG-5329 3% s/factura:</span><span>$${Number(t.ivaRG).toLocaleString('es-AR')}</span></div>
        ` : t.factura === 'todo_factura' ? `
          <div class="fiscal-fila"><span>IVA ${t.iva}%:</span><span>$${Number(t.ivaTotal).toLocaleString('es-AR')}</span></div>
          <div class="fiscal-fila"><span>IVA RG-5329 3%:</span><span>$${Number(t.ivaRG).toLocaleString('es-AR')}</span></div>
        ` : `
          <div class="fiscal-fila"><span>Todo Remito (sin IVA)</span><span></span></div>
        `}
        <div class="fiscal-fila total-fila">
          <span>TOTAL A PAGAR:</span>
          <span>$${Number(t.total).toLocaleString('es-AR')}</span>
        </div>
        ${t.bonif > 0 && t.totalKg > 0 ? `
          <div class="bonif-box">
            <i class="ti ti-gift" aria-hidden="true"></i> <b>Bonificación ${t.bonif}% en producto</b>
            <div style="margin-top:6px;font-size:12px;display:flex;flex-direction:column;gap:2px">
              <div style="display:flex;justify-content:space-between"><span>Pedido:</span><span>${t.totalKg.toLocaleString('es-AR',{maximumFractionDigits:1})} kg</span></div>
              <div style="display:flex;justify-content:space-between;color:#1d9e75"><span>Bonificación:</span><span>+ ${t.kgBonificados.toLocaleString('es-AR',{maximumFractionDigits:1})} kg</span></div>
              <div style="display:flex;justify-content:space-between;font-weight:600;border-top:1px solid rgba(0,0,0,0.1);padding-top:3px;margin-top:2px"><span>Entregar total:</span><span>${t.kgAEntregar.toLocaleString('es-AR',{maximumFractionDigits:1})} kg</span></div>
            </div>
          </div>` : ''}
      </div>

      <div class="form-seccion">FECHA Y ENTREGA</div>
      <div class="campo">
        <label>Fecha del pedido</label>
        <input type="date" id="pedido-fecha" value="${new Date().toISOString().split('T')[0]}" max="${new Date().toISOString().split('T')[0]}">
        <small style="color:var(--color-text-tertiary);font-size:11px;display:block;margin-top:4px">Cambiala si estás cargando un pedido de una fecha anterior</small>
      </div>
      <div class="campo">
        <label>Fecha de entrega</label>
        <input type="date" id="pedido-fecha-entrega">
      </div>
      <div class="campo">
        <label>Observaciones</label>
        <textarea id="pedido-observaciones" rows="2" placeholder="Indicaciones especiales..."></textarea>
      </div>

      <div class="form-botones" style="margin-top:20px">
        <button class="btn-cancelar" onclick="guardarBorrador()"><i class="ti ti-device-floppy" aria-hidden="true"></i> Guardar borrador</button>
        <button class="btn-guardar-inline" onclick="confirmarPedido()"><i class="ti ti-circle-check" aria-hidden="true"></i> Confirmar pedido</button>
      </div>
    </div>
  `
  mostrarVistaPedidos('resumen')
}

// ── CONFIRMAR PEDIDO ─────────────────────────────
async function confirmarPedido() {
  const rol     = await cargarRolUsuario()
  const t       = calcularTotales()
  const cliente = pedidoActual.cliente
  const fecha   = document.getElementById('pedido-fecha-entrega').value
  const obs     = document.getElementById('pedido-observaciones').value

  // Fecha del pedido (permite cargar pedidos anteriores). Por defecto hoy.
  const fechaPedidoInput = document.getElementById('pedido-fecha')?.value
  const hoyStr = new Date().toISOString().split('T')[0]
  const fechaPedidoStr = fechaPedidoInput || hoyStr
  // Si es una fecha pasada, usar mediodía de ese día; si es hoy, usar el momento actual
  const fechaPedidoISO = fechaPedidoStr === hoyStr
    ? new Date().toISOString()
    : new Date(fechaPedidoStr + 'T12:00:00').toISOString()

  if (Object.keys(pedidoActual.items).length === 0) {
    avisar('No hay productos en el pedido'); return
  }

  // Estado según quién crea
  // Cliente y vendedor: el pedido queda pendiente de aprobación. Admin/empresa: confirmado directo.
  const estado = (rol === 'cliente' || rol === 'vendedor') ? 'pendiente_aprobacion' : 'confirmado'

  // Determinar el vendedor del pedido (vendedor_id es NOT NULL, nunca puede quedar null)
  let vendedorPedido = null
  // 1) Traer el vendedor real de la ficha del cliente desde la base (no confiar en memoria)
  const { data: cliFresh } = await db.from('clientes').select('vendedor_id').eq('id', cliente.id).single()
  if (cliFresh?.vendedor_id) {
    vendedorPedido = cliFresh.vendedor_id
  } else if (rol === 'vendedor' || rol === 'admin') {
    // Si lo crea un vendedor/admin y el cliente no tiene vendedor, usar al que lo crea
    vendedorPedido = usuarioActual.id
  }
  // 2) Fallback final: si sigue null (cliente sin vendedor, lo carga el cliente o empresa),
  //    asignar un admin para no violar el NOT NULL
  if (!vendedorPedido) {
    const { data: adminFb } = await db.from('perfiles').select('id').eq('rol', 'admin').eq('activo', true).limit(1).single()
    vendedorPedido = adminFb?.id || usuarioActual.id
  }

  // Calcular vencimiento desde la fecha del pedido
  const diasVenc = cliente.dias_vencimiento || 7
  const baseVenc = fecha ? new Date(fecha) : new Date(fechaPedidoStr + 'T12:00:00')
  const fechaVenc = new Date(baseVenc.getTime() + diasVenc * 86400000).toISOString().split('T')[0]

  // Crear pedido
  const { data: pedido, error } = await db.from('pedidos').insert({
    cliente_id:              cliente.id,
    vendedor_id:             vendedorPedido,
    estado,
    fecha_pedido:            fechaPedidoStr,
    created_at:              fechaPedidoISO,
    fecha_entrega:           fecha || null,
    subtotal:                t.subtotal,
    descuento:               t.descuentoMonto,
    iva_total:               t.ivaTotal,
    iva_rg:                  t.ivaRG,
    total:                   t.total,
    condicion_pago:          'contado',
    observaciones:           obs || null,
    fecha_vencimiento_cobro: fechaVenc,
    creado_por_rol:          rol,
    etapa:                   'pedido'
  }).select().single()

  let pedidoFinal = pedido
  if (error) {
    // Si falló (quizás created_at es de solo lectura), reintentar sin forzar created_at
    console.warn('Insert con created_at falló, reintentando sin él:', error.message)
    const r2 = await db.from('pedidos').insert({
      cliente_id:              cliente.id,
      vendedor_id:             vendedorPedido,
      estado,
      fecha_pedido:            fechaPedidoStr,
      fecha_entrega:           fecha || null,
      subtotal:                t.subtotal,
      descuento:               t.descuentoMonto,
      iva_total:               t.ivaTotal,
    iva_rg:                  t.ivaRG,
      total:                   t.total,
      condicion_pago:          'contado',
      observaciones:           obs || null,
      fecha_vencimiento_cobro: fechaVenc,
      creado_por_rol:          rol,
      etapa:                   'pedido'
    }).select().single()
    if (r2.error) { avisar('Error al guardar: ' + r2.error.message); return }
    pedidoFinal = r2.data
  }
  const pedido_ok = pedidoFinal

  // Crear items del pedido (usando la lógica por tipo_precio)
  const descuentoCli = cliente.descuento_pct || 0
  const itemsParaInsertar = []
  Object.values(pedidoActual.items).forEach(item => {
    const p    = item.producto
    const cant = item.cantidad || 0
    if (cant === 0) return

    const tipo = p.tipo_precio || 'por_unidad'
    let precioUnitario = 0, lineaSubtotal = 0, lineaKg = 0

    if (tipo === 'por_kg') {
      const kgCaja = Number(p.kg_por_caja) || 0
      precioUnitario = kgCaja * Number(p.precio_por_kg || 0)   // precio por caja
      lineaSubtotal  = cant * precioUnitario
      lineaKg        = cant * kgCaja
    } else if (tipo === 'por_unidad_caja') {
      const uxc = Number(p.unidades_por_caja) || 1
      precioUnitario = uxc * Number(p.precio_1 || 0)            // precio por caja
      lineaSubtotal  = cant * precioUnitario
      lineaKg        = cant * (Number(p.kg_por_caja) || 0)
    } else {
      precioUnitario = Number(p.precio_1 || 0)                  // precio por unidad
      lineaSubtotal  = cant * precioUnitario
      lineaKg        = cant * (Number(p.kg_por_unidad) || 0)
    }

    itemsParaInsertar.push({
      pedido_id:       pedido_ok.id,
      producto_id:     p.id,
      cantidad:        cant,
      precio_unitario: precioUnitario,
      descuento_pct:   descuentoCli,
      alicuota_iva:    p.alicuota_iva,
      subtotal:        lineaSubtotal * (1 - descuentoCli / 100),
      kg:              lineaKg
    })
  })

  await db.from('pedido_items').insert(itemsParaInsertar)

  // Guardar el total de kg en el pedido
  await db.from('pedidos').update({ total_kg: t.totalKg }).eq('id', pedido_ok.id).then(r=>r,()=>{})

  // Registrar en historial
  await registrarHistorial(pedido_ok.id, 'pedido_creado',
    `Pedido creado por ${rol} — $${Number(t.total).toLocaleString('es-AR')}`)

  // Si lo creó cliente o vendedor, notificar a la empresa/admin para que lo apruebe
  if (rol === 'cliente' || rol === 'vendedor') {
    const quien = rol === 'cliente' ? cliente.razon_social : 'vendedor (' + cliente.razon_social + ')'
    await db.from('notificaciones_admin').insert({
      tipo: 'pedido_nuevo',
      titulo: 'Nuevo pedido para aprobar',
      mensaje: `Nuevo pedido #${pedido_ok.numero} de ${quien} para aprobar — $${Number(t.total).toLocaleString('es-AR')}`,
      pedido_id: pedido_ok.id,
      leida: false
    })
  }

  // Borrar borrador si había
  if (pedidoActual.borrador_id) {
    await db.from('pedidos').delete().eq('id', pedidoActual.borrador_id)
  }

  pedidoActual = { cliente: null, items: {}, borrador_id: null }

  if (rol === 'cliente' || rol === 'vendedor') {
    avisar('✅ Pedido cargado. Quedó pendiente de aprobación.')
  } else {
    avisar('✅ Pedido confirmado correctamente.')
  }

  mostrarVistaPedidos('lista')
  cargarPedidos()
}

// ── GUARDAR BORRADOR ─────────────────────────────
async function guardarBorrador() {
  if (!pedidoActual.cliente) { avisar('Seleccioná un cliente primero'); return }
  const t = calcularTotales()

  const { data: pedido, error } = await db.from('pedidos').insert({
    cliente_id:  pedidoActual.cliente.id,
    vendedor_id: usuarioActual.id,
    estado:      'borrador',
    subtotal:    t.subtotal,
    descuento:   t.descuentoMonto,
    iva_total:   t.ivaTotal,
    iva_rg:      t.ivaRG,
    total:       t.total,
    etapa:       'pedido',
    observaciones: document.getElementById('pedido-observaciones')?.value || null
  }).select().single()

  if (error) { avisar('Error al guardar borrador'); return }

  const itemsParaInsertar = []
  Object.values(pedidoActual.items).forEach(item => {
    const p    = item.producto
    const cant = item.cantidad || 0
    if (cant === 0) return
    const tipo = p.tipo_precio || 'por_unidad'
    let precioUnitario = 0, lineaKg = 0
    if (tipo === 'por_kg') {
      precioUnitario = (Number(p.kg_por_caja)||0) * Number(p.precio_por_kg||0)
      lineaKg = cant * (Number(p.kg_por_caja)||0)
    } else if (tipo === 'por_unidad_caja') {
      precioUnitario = (Number(p.unidades_por_caja)||1) * Number(p.precio_1||0)
      lineaKg = cant * (Number(p.kg_por_caja)||0)
    } else {
      precioUnitario = Number(p.precio_1||0)
      lineaKg = cant * (Number(p.kg_por_unidad)||0)
    }
    itemsParaInsertar.push({
      pedido_id: pedido.id, producto_id: p.id, cantidad: cant,
      precio_unitario: precioUnitario,
      descuento_pct: pedidoActual.cliente.descuento_pct || 0,
      alicuota_iva: p.alicuota_iva, subtotal: 0, kg: lineaKg
    })
  })
  if (itemsParaInsertar.length > 0) await db.from('pedido_items').insert(itemsParaInsertar)
  await db.from('pedidos').update({ total_kg: t.totalKg }).eq('id', pedido.id).then(r=>r,()=>{})

  avisar('💾 Borrador guardado correctamente')
  mostrarVistaPedidos('lista')
  cargarPedidos()
}

// ── APROBAR / RECHAZAR PEDIDO ────────────────────
// Aprueba el pedido y notifica al cliente, sin abrir la ficha
async function aprobarPedidoSilencioso(pedidoId) {
  const { error } = await db.from('pedidos').update({
    estado:           'confirmado',
    aprobado_por:     usuarioActual.id,
    fecha_aprobacion: new Date().toISOString()
  }).eq('id', pedidoId)
  if (error) { avisar('Error al aprobar: ' + error.message); return }
  await registrarHistorial(pedidoId, 'estado_cambiado', 'Pedido aprobado')

  const { data: p } = await db.from('pedidos').select('cliente_id, numero').eq('id', pedidoId).single()
  if (p?.cliente_id) {
    await db.from('notificaciones').insert({
      cliente_id: p.cliente_id,
      tipo: 'pedido_aceptado',
      titulo: '¡Pedido aceptado!',
      mensaje: `Tu pedido #${p.numero} fue aceptado. Lo estamos preparando.`,
      leida: false
    })
  }
}

async function aprobarPedido(pedidoId) {
  const { error } = await db.from('pedidos').update({
    estado:           'confirmado',
    aprobado_por:     usuarioActual.id,
    fecha_aprobacion: new Date().toISOString()
  }).eq('id', pedidoId)

  if (error) { avisar('Error al aprobar'); return }
  await registrarHistorial(pedidoId, 'estado_cambiado', 'Pedido aprobado por el vendedor')

  // Notificar al cliente que su pedido fue aceptado
  const { data: p } = await db.from('pedidos').select('cliente_id, numero').eq('id', pedidoId).single()
  if (p?.cliente_id) {
    await db.from('notificaciones').insert({
      cliente_id: p.cliente_id,
      tipo: 'pedido_aceptado',
      titulo: '¡Pedido aceptado!',
      mensaje: `Tu pedido #${p.numero} fue aceptado. Lo estamos preparando.`,
      leida: false
    })
  }

  await cargarCobrosPedido(pedidoId)
  await abrirPedido(pedidoId)
}

async function rechazarPedido(pedidoId) {
  const motivo = prompt('¿Por qué rechazás este pedido?')
  if (!motivo) return

  await db.from('pedidos').update({
    estado:         'rechazado',
    motivo_rechazo: motivo
  }).eq('id', pedidoId)

  await registrarHistorial(pedidoId, 'estado_cambiado', `Pedido rechazado: ${motivo}`)
  await abrirPedido(pedidoId)
}


// ================================================
// LA CABAÑA — Módulo de Cobranza
// ================================================

let _cobFiltroClienteId   = null
let _cobFiltroClienteNombre = null
let _cobFiltroVendedorId  = null
let _cobFiltroVendedorNombre = null
let _cobEstado            = 'todos'
let _cobClientesCache     = []
let _cobVendedoresCache   = []
let _cobroPedidoActualId  = null

// ── CARGAR COBRANZA ──────────────────────────────
async function cargarCobranza() {
  const rol      = await cargarRolUsuario()
  const esAdmin  = rol === 'admin' || rol === 'empresa'
  const hoy      = new Date().toISOString().split('T')[0]
  const desde    = document.getElementById('cob-fecha-desde')?.value || ''
  const hasta    = document.getElementById('cob-fecha-hasta')?.value || ''

  // Mostrar/ocultar filtro vendedor según rol
  const vendWrap = document.getElementById('cob-vendedor-wrap')
  if (vendWrap) vendWrap.style.display = esAdmin ? 'block' : 'none'

  const clienteFiltro = await getClienteIdFiltro()

  // Query pedidos con cobros pendientes o cobrados
  let query = db.from('pedidos')
    .select(`id, numero, total, monto_cobrado, estado_cobro, etapa,
             fecha_vencimiento_cobro, fecha_pedido, vendedor_id,
             clientes(id, razon_social, telefono), documentos_pedido(tipo, ia_numero)`)
    .not('etapa', 'eq', 'cancelado')
    .in('etapa', ['facturado', 'enviado', 'recibido', 'cobrado'])
    .order('fecha_vencimiento_cobro', { ascending: true, nullsFirst: false })

  // Filtrado por rol: cliente ve solo lo suyo, vendedor lo de sus clientes, admin todo
  if (clienteFiltro) {
    query = query.eq('cliente_id', clienteFiltro)
  } else if (rol === 'vendedor') {
    query = query.eq('vendedor_id', usuarioActual.id)
  }
  if (_cobFiltroClienteId)  query = query.eq('cliente_id', _cobFiltroClienteId)
  if (_cobFiltroVendedorId) query = query.eq('vendedor_id', _cobFiltroVendedorId)
  if (desde) query = query.gte('fecha_pedido', desde)
  if (hasta) query = query.lte('fecha_pedido', hasta + 'T23:59:59')

  // Filtro por estado
  if (_cobEstado === 'vencido')   query = query.or('estado_cobro.is.null,estado_cobro.eq.pendiente,estado_cobro.eq.parcial').lt('fecha_vencimiento_cobro', hoy)
  if (_cobEstado === 'pendiente') query = query.or('estado_cobro.is.null,estado_cobro.eq.pendiente,estado_cobro.eq.parcial')
  if (_cobEstado === 'cobrado')   query = query.eq('estado_cobro', 'cobrado')

  const { data: pedidos, error: pedErr } = await query
  if (pedErr) { console.error('Cobranza error:', pedErr); return }

  // Para el cliente: marcar qué pedidos tienen factura subida (para habilitar "Informar pago")
  if (rol === 'cliente' && pedidos && pedidos.length > 0) {
    const ids = pedidos.map(p => p.id)
    const { data: docs } = await db.from('documentos_pedido').select('pedido_id').in('pedido_id', ids)
    const conFactura = new Set((docs || []).map(d => d.pedido_id))
    pedidos.forEach(p => { p._tieneFactura = conFactura.has(p.id) })
  }

  // Calcular stats
  await renderCobStats(pedidos, hoy, esAdmin)

  // Renderizar lista
  renderListaCobranza(pedidos, hoy, esAdmin)
}

// ── STATS ────────────────────────────────────────
async function renderCobStats(pedidos, hoy, esAdmin) {
  const pendientes = pedidos?.filter(p => p.estado_cobro !== 'cobrado') || []
  const cobrados   = pedidos?.filter(p => p.estado_cobro === 'cobrado') || []
  const vencidos   = pendientes.filter(p => p.fecha_vencimiento_cobro && p.fecha_vencimiento_cobro < hoy)

  const totalPendiente = pendientes.reduce((s, p) => s + (Number(p.total) - Number(p.monto_cobrado)), 0)
  const totalVencido   = vencidos.reduce((s, p) => s + (Number(p.total) - Number(p.monto_cobrado)), 0)

  // Cobrado este mes
  const inicioMes = new Date(); inicioMes.setDate(1); inicioMes.setHours(0,0,0,0)

  let cobMesQuery = db.from('cobros').select('monto').gte('created_at', inicioMes.toISOString())
  if (!esAdmin) cobMesQuery = cobMesQuery.eq('vendedor_id', usuarioActual.id)
  const { data: cobMes } = await cobMesQuery
  const totalCobradoMes = cobMes?.reduce((s, c) => s + Number(c.monto), 0) || 0

  document.getElementById('cob-stats').innerHTML = `
    <div class="cob-stats-grid">
      <div class="cob-stat-card">
        <div class="cob-stat-label">Total pendiente</div>
        <div class="cob-stat-num">${formatMonto(totalPendiente)}</div>
        <div class="cob-stat-sub">${pendientes.length} pedido${pendientes.length !== 1 ? 's' : ''}</div>
      </div>
      <div class="cob-stat-card">
        <div class="cob-stat-label">Cobrado este mes</div>
        <div class="cob-stat-num">${formatMonto(totalCobradoMes)}</div>
        <div class="cob-stat-sub">${cobMes?.length || 0} cobro${(cobMes?.length || 0) !== 1 ? 's' : ''}</div>
      </div>
      <div class="cob-stat-card rojo">
        <div class="cob-stat-label">Total vencido</div>
        <div class="cob-stat-num rojo">${formatMonto(totalVencido)}</div>
        <div class="cob-stat-sub rojo">${vencidos.length} vencido${vencidos.length !== 1 ? 's' : ''}</div>
      </div>
    </div>`
}

// ── LISTA ─────────────────────────────────────────
function renderListaCobranza(pedidos, hoy, esAdmin) {
  const el = document.getElementById('lista-cobranza')

  // Separar pendientes y cobrados
  const pendientes = (pedidos || []).filter(p => p.estado_cobro !== 'cobrado')
  const cobrados   = (pedidos || []).filter(p => p.estado_cobro === 'cobrado')

  // Guardar para las pestañas
  _cobPendientes = pendientes
  _cobPendientesAll = pendientes
  _cobCobrados = cobrados
  _cobHoy = hoy
  _cobEsAdmin = esAdmin

  // ¿Mostrar pestaña "Por verificar"? Solo admin/vendedor (no cliente)
  const mostrarVerificar = rolUsuarioActual !== 'cliente'

  // Pestañas
  let html = `
    <div class="pedidos-pestanas" style="margin-bottom:14px">
      <button class="ped-pestana activa" id="cob-pest-porcobrar" onclick="cambiarPestanaCobranza('porcobrar')">
        Por cobrar <span class="ped-pest-badge" style="${pendientes.length===0?'display:none':''}">${pendientes.length}</span>
      </button>
      ${mostrarVerificar ? `
      <button class="ped-pestana" id="cob-pest-verificar" onclick="cambiarPestanaCobranza('verificar')">
        Por verificar <span class="ped-pest-badge" id="cob-badge-verificar" style="background:#ba7517;display:none">0</span>
      </button>` : ''}
      <button class="ped-pestana" id="cob-pest-pagos" onclick="cambiarPestanaCobranza('pagos')">
        Pagos
      </button>
      <button class="ped-pestana" id="cob-pest-deuda" onclick="cambiarPestanaCobranza('deuda')">
        Deuda
      </button>
    </div>
    <div id="cob-contenido-pestana"></div>`

  el.innerHTML = html
  cambiarPestanaCobranza(_cobPestanaInicial || 'porcobrar')
  _cobPestanaInicial = null

  // Cargar pagos por verificar en segundo plano (para el badge)
  if (mostrarVerificar) cargarPagosPorVerificar()
}

let _cobPendientes = [], _cobPendientesAll = [], _cobCobrados = [], _cobHoy = null, _cobEsAdmin = false
let _pagosPorVerificar = []

// Accesos directos desde el Dashboard ("Qué hacer hoy")
let _cobPestanaInicial = null
function irACobranza(estado) {
  if (estado) _cobEstado = estado
  _cobPestanaInicial = 'porcobrar'
  mostrarSeccion('cobranza')
}
function irAPagosPorRendir() {
  _cobPestanaInicial = 'pagos'
  mostrarSeccion('cobranza')
}

// Búsqueda por N° de pedido, factura o remito en Cobranza (filtra "Por cobrar")
function aplicarBusquedaCobranza() {
  const q = (document.getElementById('buscador-cobranza')?.value || '').trim().toLowerCase()
  let lista = _cobPendientesAll
  if (q) {
    lista = lista.filter(p => {
      if (String(p.numero).toLowerCase().includes(q)) return true
      return (p.documentos_pedido || []).some(d => (d.ia_numero || '').toLowerCase().includes(q))
    })
  }
  _cobPendientes = lista
  cambiarPestanaCobranza('porcobrar')
}

// Traer los pagos informados pendientes de verificar
async function cargarPagosPorVerificar() {
  const rol = await cargarRolUsuario()
  let query = db.from('pagos_informados')
    .select('*, pedidos(numero, total, vendedor_id, clientes(razon_social))')
    .eq('estado', 'pendiente_verificar')
    .order('created_at', { ascending: false })

  const { data, error } = await query
  if (error) { console.warn('No se pudieron cargar pagos por verificar:', error.message); _pagosPorVerificar = []; return }

  let pagos = data || []
  // Si es vendedor, filtrar solo los de sus clientes
  if (rol === 'vendedor') {
    pagos = pagos.filter(pg => pg.pedidos?.vendedor_id === usuarioActual.id)
  }
  _pagosPorVerificar = pagos

  // Badge
  const badge = document.getElementById('cob-badge-verificar')
  if (badge) {
    badge.textContent = pagos.length
    badge.style.display = pagos.length ? 'inline' : 'none'
  }
}

async function cambiarPestanaCobranza(cual) {
  ;['porcobrar','verificar','pagos','deuda'].forEach(t =>
    document.getElementById('cob-pest-'+t)?.classList.toggle('activa', cual === t))

  const cont = document.getElementById('cob-contenido-pestana')
  if (!cont) return

  // Pagos: reutiliza el motor de reportes (vista Por rendir / Rendidos)
  if (cual === 'pagos') {
    _repTarget = 'cob-contenido-pestana'; _repTipo = 'pagos'; _pagosVista = 'pendientes'; _repPeriodo = 'mes'
    cont.innerHTML = '<p class="vacio" style="padding:30px 20px;text-align:center">Cargando...</p>'
    cargarReporte()
    return
  }

  // Deuda: antigüedad + cobrado por medio de pago (dos bloques)
  if (cual === 'deuda') {
    _repPeriodo = 'mes'
    const { desde, hasta } = getRepRango()
    cont.innerHTML = `
      <div class="rep-subtitulo">DEUDA POR ANTIGÜEDAD</div>
      <div id="cob-deuda-antig"><p class="vacio">Cargando...</p></div>
      <div style="height:20px"></div>
      <div class="rep-subtitulo">COBRADO POR MEDIO DE PAGO (ESTE MES)</div>
      <div id="cob-deuda-medio"></div>`
    _repTarget = 'cob-deuda-antig'; await reporteDeudaAntiguedad(desde, hasta)
    _repTarget = 'cob-deuda-medio'; await reporteCobranzas(desde, hasta)
    return
  }

  if (cual === 'verificar') {
    if (_pagosPorVerificar.length === 0) {
      cont.innerHTML = '<p class="vacio" style="padding:40px 20px;text-align:center">No hay pagos por verificar</p>'
      return
    }
    cont.innerHTML = _pagosPorVerificar.map(pg => renderPagoPorVerificar(pg)).join('')
    return
  }

  const lista = cual === 'porcobrar' ? _cobPendientes : _cobCobrados
  if (lista.length === 0) {
    cont.innerHTML = `<p class="vacio" style="padding:40px 20px;text-align:center">${cual === 'porcobrar' ? 'No hay pedidos por cobrar' : 'No hay pedidos cobrados aún'}</p>`
    return
  }
  cont.innerHTML = lista.map(p => renderCobCard(p, _cobHoy, _cobEsAdmin, cual === 'cobrados')).join('')
}

// Tarjeta de un pago informado por verificar
function renderPagoPorVerificar(pg) {
  const ped = pg.pedidos || {}
  const cliente = ped.clientes?.razon_social || 'Cliente'
  return `
    <div class="cob-card" style="border-left:3px solid #ba7517">
      <div class="cob-card-left">
        <div class="cob-card-cliente">${cliente}</div>
        <div class="cob-card-pedido">Pedido #${ped.numero || '-'} · ${labelMedio(pg.medio_pago)}</div>
        ${pg.orden_pago ? `<div style="font-size:12px;color:var(--color-text-tertiary)">Orden/Ref: ${pg.orden_pago}</div>` : ''}
        ${pg.comprobante_url ? `<a href="${pg.comprobante_url}" target="_blank" style="font-size:12px;color:var(--color-marca)" onclick="event.stopPropagation()"><i class="ti ti-paperclip" aria-hidden="true"></i> Ver comprobante</a>` : '<span style="font-size:12px;color:var(--color-text-tertiary)">Sin comprobante</span>'}
      </div>
      <div class="cob-card-right">
        <div class="cob-card-monto">${formatMonto(Number(pg.monto))}</div>
        <div class="cob-card-acciones">
          <button onclick="event.stopPropagation(); verificarPagoInformado('${pg.id}')" class="btn-cobrar" style="background:#1d9e75">
            <i class="ti ti-check" aria-hidden="true"></i> Verificar
          </button>
          <button onclick="event.stopPropagation(); rechazarPagoInformado('${pg.id}')" class="btn-secundario" style="font-size:12px;padding:6px 10px;color:#e24b4a;border-color:#f0c4c4">
            Rechazar
          </button>
        </div>
      </div>
    </div>`
}

// Rechazar un pago informado
async function rechazarPagoInformado(pagoId) {
  if (!await confirmar('¿Rechazar este pago informado? El cliente deberá volver a informarlo.', 'Rechazar')) return
  const { error } = await db.from('pagos_informados').update({ estado: 'rechazado', verificado_por: usuarioActual.id }).eq('id', pagoId)
  if (error) { avisar('Error: ' + error.message); return }
  await cargarPagosPorVerificar()
  cambiarPestanaCobranza('verificar')
}

function renderCobCard(p, hoy, esAdmin, esCobrado = false) {
  const venc     = p.fecha_vencimiento_cobro
  const pendiente = Number(p.total) - Number(p.monto_cobrado)
  const pct      = p.total > 0 ? Math.min((Number(p.monto_cobrado) / Number(p.total)) * 100, 100) : 0

  // Color según urgencia
  let color = '#1d9e75', bgAlerta = '#e1f5ee', textAlerta = '#085041', textoAlerta = ''
  if (!esCobrado && venc) {
    const diasRestantes = Math.ceil((new Date(venc) - new Date(hoy)) / 86400000)
    if (diasRestantes < 0) {
      color = '#e24b4a'; bgAlerta = '#fcebeb'; textAlerta = '#a32d2d'
      textoAlerta = `Vencido hace ${Math.abs(diasRestantes)} día${Math.abs(diasRestantes) !== 1 ? 's' : ''}`
    } else if (diasRestantes <= 3) {
      color = '#ef9f27'; bgAlerta = '#faeeda'; textAlerta = '#633806'
      textoAlerta = `Vence en ${diasRestantes} día${diasRestantes !== 1 ? 's' : ''}`
    } else if (diasRestantes <= 7) {
      color = '#ba7517'; bgAlerta = '#faeeda'; textAlerta = '#633806'
      textoAlerta = `Vence en ${diasRestantes} días`
    } else {
      textoAlerta = `Vence en ${diasRestantes} días`
    }
  }

  const tel = p.clientes?.telefono?.replace(/\D/g, '') || ''

  return `
    <div class="cob-card ${esCobrado ? 'cob-card-cobrada' : ''}" style="border-left:3px solid ${color};cursor:pointer"
      onclick="abrirDetalleCob('${p.id}')">
      <div class="cob-card-main">
        <div class="cob-card-top">
          <span class="cob-card-cliente">${p.clientes?.razon_social || '-'}</span>
          ${textoAlerta ? `<span class="cob-alerta-badge" style="background:${bgAlerta};color:${textAlerta}">${textoAlerta}</span>` : ''}
          ${esCobrado ? `<span class="cob-alerta-badge" style="background:#e1f5ee;color:#085041"><i class="ti ti-circle-check" aria-hidden="true"></i> Cobrado</span>` : ''}
        </div>
        <div class="cob-card-meta">
          <span>Pedido #${p.numero}</span>
          ${numDocsSpans(p).join('')}
          ${venc ? `<span><i class="ti ti-calendar" style="font-size:12px" aria-hidden="true"></i> Vence: ${formatFecha(venc)}</span>` : ''}
          ${esAdmin && p.vendedor_nombre ? `<span><i class="ti ti-user" style="font-size:12px" aria-hidden="true"></i> ${p.vendedor_nombre}</span>` : ''}
        </div>
        ${Number(p.monto_cobrado) > 0 ? `
          <div class="cob-barra-mini">
            <div class="cob-barra-mini-fill" style="width:${pct}%;background:${color}"></div>
          </div>
          <div class="cob-parcial-info">
            <span>Cobrado: ${formatMonto(Number(p.monto_cobrado))}</span>
            <span style="color:${color}">Pendiente: ${formatMonto(pendiente)}</span>
          </div>` : ''}
      </div>
      <div class="cob-card-right">
        <div class="cob-card-monto" style="color:${esCobrado ? 'var(--color-text-secondary)' : 'var(--color-text-primary)'}">
          ${formatMonto(esCobrado ? Number(p.total) : pendiente)}
        </div>
        <div class="cob-card-acciones">
          ${tel && rolUsuarioActual !== 'cliente' ? `<a href="${waLink(tel)}" target="_blank" class="btn-whatsapp" onclick="event.stopPropagation()">
            <i class="ti ti-brand-whatsapp" aria-hidden="true"></i>
          </a>` : ''}
          ${!esCobrado ? (rolUsuarioActual === 'cliente' ? (
            (['facturado','enviado','recibido','cobrado'].includes(p.etapa) && p._tieneFactura) ? `
            <button onclick="event.stopPropagation(); abrirInformarPago('${p.id}', '${(p.clientes?.razon_social || '').replace(/'/g,"\\'")}', ${pendiente})" class="btn-cobrar">
              <i class="ti ti-upload" aria-hidden="true"></i> Informar pago
            </button>` : `
            <div style="font-size:12px;color:var(--color-text-tertiary);display:flex;align-items:center;gap:5px;padding:6px 10px;background:var(--color-background-secondary);border-radius:8px">
              <i class="ti ti-clock" aria-hidden="true"></i> Esperando factura
            </div>`
          ) : `
            <button onclick="event.stopPropagation(); abrirCobroModal('${p.id}')" class="btn-cobrar">
              <i class="ti ti-cash" aria-hidden="true"></i> Cobrar
            </button>`) : `<button onclick="descargarPDF('${p.id}')" class="btn-secundario" style="font-size:12px;padding:6px 12px">
            <i class="ti ti-file-download" aria-hidden="true"></i> PDF
          </button>`}
        </div>
      </div>
    </div>`
}

// ── MODAL COBRO RÁPIDO ───────────────────────────
function abrirModalCobro(pedidoId, clienteNombre, pendiente) {
  _cobroPedidoActualId = pedidoId
  document.getElementById('modal-cobro-titulo').textContent = 'Registrar cobro'
  document.getElementById('modal-cobro-info').innerHTML = `
    <div style="font-weight:500">${clienteNombre}</div>
    <div style="color:var(--color-text-secondary);margin-top:4px">Pendiente: ${formatMonto(pendiente)}</div>`
  document.getElementById('mc-monto').value = pendiente.toFixed(2)
  document.getElementById('mc-nota').value = ''
  document.getElementById('mc-foto').value = ''
  document.getElementById('mc-error').style.display = 'none'
  document.getElementById('mc-medio').onchange = function() {
    const es = this.value === 'cheque' || this.value === 'echeq'
    document.getElementById('mc-campo-cheque').style.display = es ? 'block' : 'none'
  }
  const modal = document.getElementById('modal-cobro')
  modal.style.display = 'flex'
}

function cerrarModalCobro() {
  document.getElementById('modal-cobro').style.display = 'none'
  _cobroPedidoActualId = null
}

async function guardarCobroRapido() {
  if (!_cobroPedidoActualId) return
  const medio  = document.getElementById('mc-medio').value
  const monto  = parseFloat(document.getElementById('mc-monto').value)
  const nota   = document.getElementById('mc-nota').value.trim()
  const foto   = document.getElementById('mc-foto').files[0]
  const fechaCheque = document.getElementById('mc-fecha-cheque').value

  if (!monto || monto <= 0) {
    document.getElementById('mc-error').textContent = 'Ingresá un monto válido'
    document.getElementById('mc-error').style.display = 'block'
    return
  }

  const { data: pedido } = await db.from('pedidos')
    .select('total, monto_cobrado').eq('id', _cobroPedidoActualId).single()

  const pendiente = Number(pedido.total) - Number(pedido.monto_cobrado)
  if (monto > pendiente + 0.01) {
    const exceso = monto - pendiente
    const ok = await confirmar(`El monto supera el saldo pendiente ($${pendiente.toLocaleString('es-AR')}) en $${exceso.toLocaleString('es-AR')}. ¿Registrar igual?`, 'Registrar')
    if (!ok) return
  }

  let fotoUrl = null
  if (foto) {
    const ext = foto.name.split('.').pop()
    const path = `${_cobroPedidoActualId}/${medio}_${Date.now()}.${ext}`
    const { error: upErr } = await db.storage.from('comprobantes').upload(path, foto, { upsert: true })
    if (!upErr) { const { data: ud } = db.storage.from('comprobantes').getPublicUrl(path); fotoUrl = ud.publicUrl }
  }

  const estadoMap = { efectivo:'cobrado_efectivo', transferencia:'cobrado_transferencia', cheque:'cobrado_cheque', echeq:'cobrado_cheque' }
  const nuevoMonto = Number(pedido.monto_cobrado) + monto
  const pagoCompleto = (Number(pedido.total) - nuevoMonto) <= 0.01

  const { error } = await db.from('cobros').insert({
    pedido_id:  _cobroPedidoActualId,
    vendedor_id: usuarioActual.id,
    estado:     estadoMap[medio] || 'cobrado_efectivo',
    monto, medio_pago: medio,
    foto_url: fotoUrl, nota: nota || null,
    fecha_vencimiento_cheque: fechaCheque || null
  })

  if (error) {
    document.getElementById('mc-error').textContent = 'Error: ' + error.message
    document.getElementById('mc-error').style.display = 'block'
    return
  }

  const updateData = { monto_cobrado: nuevoMonto }
  // Estado de cobro del PEDIDO: pendiente / parcial / cobrado (distinto del estado del cobro)
  updateData.estado_cobro = pagoCompleto ? 'cobrado' : (nuevoMonto > 0 ? 'parcial' : 'pendiente')
  if (pagoCompleto) updateData.etapa = 'cobrado'
  await db.from('pedidos').update(updateData).eq('id', _cobroPedidoActualId)
  await registrarHistorial(_cobroPedidoActualId, 'cobro_registrado',
    `${labelMedio(medio)} por ${formatMonto(monto)}`)

  cerrarModalCobro()
  await cargarCobranza()
}

// ── FILTROS COBRANZA ─────────────────────────────
async function toggleCobFiltroClientes() {
  const dropdown = document.getElementById('cob-filtro-cliente-dropdown')
  if (!dropdown) return
  const visible = dropdown.style.display !== 'none'
  if (visible) { dropdown.style.display = 'none'; return }
  dropdown.style.display = 'block'
  if (_cobClientesCache.length === 0) {
    document.getElementById('cob-filtro-cliente-lista').innerHTML =
      '<p style="padding:12px;color:var(--color-text-secondary);font-size:13px">Cargando...</p>'
    const { data } = await db.from('clientes').select('id, razon_social').eq('activo', true).order('razon_social')
    _cobClientesCache = data || []
  }
  renderCobFiltroClientes(_cobClientesCache)
  setTimeout(() => { document.addEventListener('click', cerrarCobDropdownAfuera, { once: true }) }, 100)
}

function cerrarCobDropdownAfuera(e) {
  ['cob-filtro-cliente-dropdown','cob-filtro-vendedor-dropdown'].forEach(id => {
    const el = document.getElementById(id)
    if (el && !el.contains(e.target)) el.style.display = 'none'
  })
}

function filtrarCobClientes() {
  const q = document.getElementById('cob-filtro-cliente-buscar')?.value?.toLowerCase() || ''
  renderCobFiltroClientes(q ? _cobClientesCache.filter(c => c.razon_social.toLowerCase().includes(q)) : _cobClientesCache)
}

function renderCobFiltroClientes(clientes) {
  document.getElementById('cob-filtro-cliente-lista').innerHTML = [
    `<div onclick="seleccionarCobCliente(null,'Todos los clientes')" class="cob-dropdown-item">Todos los clientes</div>`,
    ...clientes.map(c => `<div onclick="seleccionarCobCliente('${c.id}','${c.razon_social.replace(/'/g,"\\'")}')" class="cob-dropdown-item">${c.razon_social}</div>`)
  ].join('')
}

function seleccionarCobCliente(id, nombre) {
  _cobFiltroClienteId = id
  document.getElementById('cob-filtro-cliente-label').textContent = nombre || 'Todos los clientes'
  document.getElementById('cob-filtro-cliente-dropdown').style.display = 'none'
  cargarCobranza()
}

async function toggleCobFiltroVendedores() {
  const dropdown = document.getElementById('cob-filtro-vendedor-dropdown')
  if (!dropdown) return
  const visible = dropdown.style.display !== 'none'
  if (visible) { dropdown.style.display = 'none'; return }
  dropdown.style.display = 'block'
  if (_cobVendedoresCache.length === 0) {
    const { data } = await db.from('perfiles').select('id, nombre_completo').neq('rol', 'cliente').order('nombre_completo')
    _cobVendedoresCache = data || []
  }
  document.getElementById('cob-filtro-vendedor-lista').innerHTML = [
    `<div onclick="seleccionarCobVendedor(null,'Todos los vendedores')" class="cob-dropdown-item">Todos los vendedores</div>`,
    ..._cobVendedoresCache.map(v => `<div onclick="seleccionarCobVendedor('${v.id}','${v.nombre_completo.replace(/'/g,"\\'")}')" class="cob-dropdown-item">${v.nombre_completo}</div>`)
  ].join('')
  setTimeout(() => { document.addEventListener('click', cerrarCobDropdownAfuera, { once: true }) }, 100)
}

function seleccionarCobVendedor(id, nombre) {
  _cobFiltroVendedorId = id
  document.getElementById('cob-filtro-vendedor-label').textContent = nombre || 'Todos los vendedores'
  document.getElementById('cob-filtro-vendedor-dropdown').style.display = 'none'
  cargarCobranza()
}

function setCobEstado(estado) {
  _cobEstado = estado
  ;['vencido','pendiente','cobrado','todos'].forEach(e => {
    const btn = document.getElementById('cob-btn-' + e)
    if (btn) btn.classList.toggle('activo', e === estado)
  })
  cargarCobranza()
}

function limpiarCobFiltros() {
  _cobFiltroClienteId = null; _cobFiltroVendedorId = null; _cobEstado = 'todos'
  const cl = document.getElementById('cob-filtro-cliente-label')
  const vl = document.getElementById('cob-filtro-vendedor-label')
  if (cl) cl.textContent = 'Todos los clientes'
  if (vl) vl.textContent = 'Todos los vendedores'
  ;['vencido','pendiente','cobrado'].forEach(e => document.getElementById('cob-btn-' + e)?.classList.remove('activo'))
  document.getElementById('cob-btn-todos')?.classList.add('activo')
  const d = document.getElementById('cob-fecha-desde'); if (d) d.value = ''
  const h = document.getElementById('cob-fecha-hasta'); if (h) h.value = ''
  cargarCobranza()
}

// ── EXPORTAR ─────────────────────────────────────
async function exportarCobranza() {
  const hoy    = new Date().toISOString().split('T')[0]
  const { data: pedidos } = await db.from('pedidos')
    .select('numero, total, monto_cobrado, estado_cobro, fecha_vencimiento_cobro, clientes(razon_social)')
    .not('etapa', 'eq', 'cancelado')
    .order('fecha_vencimiento_cobro', { ascending: true })

  const rows = pedidos?.map(p => [
    `#${p.numero}`,
    p.clientes?.razon_social || '-',
    '-',
    `$${Number(p.total).toLocaleString('es-AR')}`,
    `$${Number(p.monto_cobrado).toLocaleString('es-AR')}`,
    `$${(Number(p.total) - Number(p.monto_cobrado)).toLocaleString('es-AR')}`,
    p.estado_cobro === 'cobrado' ? 'Cobrado' : (p.estado_cobro === 'parcial' ? 'Parcial' : 'Pendiente'),
    p.fecha_vencimiento_cobro ? formatFecha(p.fecha_vencimiento_cobro) : '-',
    p.fecha_vencimiento_cobro && p.fecha_vencimiento_cobro < hoy && p.estado_cobro !== 'cobrado' ? 'VENCIDO' : ''
  ]) || []

  // Usar ; como separador (estándar Excel Argentina)
  const SEP = ';'
  const csv = [
    ['Pedido','Cliente','Vendedor','Total','Cobrado','Pendiente','Estado','Vencimiento','Alerta'],
    ...rows
  ].map(r => r.map(c => String(c).replace(/;/g, ',')).join(SEP)).join('\r\n')

  // BOM para que Excel reconozca UTF-8
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' })
  const url  = URL.createObjectURL(blob)
  const a    = document.createElement('a')
  a.href = url
  a.download = `cobranza_${hoy}.csv`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}


// ── DETALLE PEDIDO EN COBRANZA ───────────────────
let _detalleCobPedidoId = null
let _detalleCobRequestId = 0

async function abrirDetalleCob(pedidoId) {
  const requestId = ++_detalleCobRequestId
  _detalleCobPedidoId = pedidoId
  const modal = document.getElementById('modal-detalle-cob')
  if (!modal) return
  modal.style.display = 'flex'
  // En escritorio: ventana centrada. En móvil: hoja desde abajo (lo maneja el CSS)
  if (window.innerWidth > 768) {
    modal.style.alignItems = 'center'
    modal.style.justifyContent = 'center'
  } else {
    modal.style.alignItems = ''
    modal.style.justifyContent = ''
  }

  // Mostrar skeleton mientras carga
  document.getElementById('mdc-titulo').textContent = 'Cargando...'
  document.getElementById('mdc-cliente').innerHTML = '<p class="vacio">Cargando...</p>'
  document.getElementById('mdc-productos').innerHTML = ''
  document.getElementById('mdc-documentos').innerHTML = ''
  document.getElementById('mdc-cobros').innerHTML = ''
  document.getElementById('mdc-historial').innerHTML = ''

  // Cargar datos en paralelo
  const [
    { data: p },
    { data: items },
    { data: cobros },
    { data: docs },
    { data: historial }
  ] = await Promise.all([
    db.from('pedidos').select('*, clientes(*)').eq('id', pedidoId).single(),
    db.from('pedido_items').select('*, productos(descripcion, unidad, codigo, tipo_precio, unidades_por_caja)').eq('pedido_id', pedidoId),
    db.from('cobros').select('*').eq('pedido_id', pedidoId).order('created_at'),
    db.from('documentos_pedido').select('*').eq('pedido_id', pedidoId).order('created_at'),
    db.from('historial_pedido').select('*').eq('pedido_id', pedidoId).order('created_at')
  ])

  if (!p) return
  // Si mientras cargaba se cerró el modal o se abrió otro pedido, no seguir pisando el contenido
  if (requestId !== _detalleCobRequestId) return

  document.getElementById('mdc-titulo').textContent = `Pedido #${p.numero}`

  // Cliente
  const c = p.clientes
  const totalCobrado = cobros?.reduce((s, cb) => s + Number(cb.monto), 0) || 0
  const pendiente    = Number(p.total) - totalCobrado
  const pct          = p.total > 0 ? Math.min((totalCobrado / Number(p.total)) * 100, 100) : 0

  document.getElementById('mdc-cliente').innerHTML = `
    <div class="info-grid">
      <div><span class="info-label">Cliente</span><span class="info-valor">${c?.razon_social || '-'}</span></div>
      <div><span class="info-label">Total</span><span class="info-valor" style="font-size:18px;font-weight:500;color:#1a3a2a">$${Number(p.total).toLocaleString('es-AR')}</span></div>
      ${(() => {
        const ivaTotal = Number(p.iva_total || 0), ivaRG = Number(p.iva_rg || 0)
        const parteFac = ivaTotal > 0 ? (ivaTotal / 0.21 + ivaTotal + ivaRG) : 0
        const parteRem = Math.max(Number(p.total) - parteFac, 0)
        if (parteFac > 0 && parteRem > 0) {
          return `
      <div><span class="info-label"><i class="ti ti-cash" aria-hidden="true"></i> Efectivo (remito)</span><span class="info-valor" style="color:#1d9e75">$${Math.round(parteRem).toLocaleString('es-AR')}</span></div>
      <div><span class="info-label"><i class="ti ti-building-bank" aria-hidden="true"></i> Transferencia (factura)</span><span class="info-valor" style="color:#0d8fd1">$${Math.round(parteFac).toLocaleString('es-AR')}</span></div>`
        }
        return ''
      })()}
      <div><span class="info-label">CUIT</span><span class="info-valor">${c?.cuit || '-'}</span></div>
      <div><span class="info-label">Facturación</span><span class="info-valor">${labelFacturacion(c?.condicion_factura, c?.pct_remito, c?.pct_factura)}</span></div>
    </div>
    <div style="margin-top:12px">
      <div class="cobro-barra-wrap">
        <div class="cobro-barra"><div class="cobro-barra-fill" style="width:${pct}%"></div></div>
        <span style="font-size:13px;font-weight:500">${Math.round(pct)}%</span>
      </div>
      <div style="display:flex;gap:16px;font-size:13px;margin-top:6px">
        <span>Cobrado: <b style="color:#1d9e75">$${totalCobrado.toLocaleString('es-AR')}</b></span>
        <span>Pendiente: <b style="color:${pendiente > 0 ? '#e24b4a' : '#1d9e75'}">$${pendiente.toLocaleString('es-AR')}</b></span>
      </div>
    </div>`

  // Productos
  document.getElementById('mdc-productos').innerHTML = items?.length
    ? `<table class="tabla tabla-responsive">
        <thead><tr><th>Producto</th><th>Cantidad</th><th>Subtotal</th></tr></thead>
        <tbody>${items.map(i => `<tr>
          <td data-label="Producto">${i.productos?.descripcion || '-'}</td>
          <td data-label="Cantidad">${textoCantidadItem(i)}</td>
          <td data-label="Subtotal">$${Number(i.subtotal).toLocaleString('es-AR')}</td>
        </tr>`).join('')}</tbody>
      </table>`
    : '<p class="vacio">Sin productos</p>'

  // Documentos (facturas)
  document.getElementById('mdc-documentos').innerHTML = docs?.length
    ? docs.map(d => `
        <div class="mdc-doc-item">
          <div>
            <span class="doc-tipo">${labelTipoDoc(d.tipo)}</span>
            ${d.ia_numero ? `<span style="font-size:12px;color:var(--color-marca);font-weight:600;margin-left:4px">${d.ia_numero}</span>` : ''}
            ${badgeVerificacion(d.verificacion)}
            <div style="font-size:12px;color:var(--color-text-tertiary);margin-top:2px">${formatFechaHora(d.created_at)}</div>
          </div>
          <a href="${d.archivo_url}" target="_blank" class="btn-ver-doc">
            <i class="ti ti-${d.archivo_tipo === 'pdf' ? 'file-type-pdf' : 'photo'}" aria-hidden="true"></i>
            Ver ${d.archivo_tipo === 'pdf' ? 'PDF' : 'imagen'}
          </a>
        </div>`).join('')
    : '<p class="vacio">Sin documentos subidos</p>'

  // Cobros con fotos
  document.getElementById('mdc-cobros').innerHTML = cobros?.length
    ? cobros.map(cb => `
        <div class="mdc-cobro-item">
          <div class="mdc-cobro-info">
            <span class="cobro-medio">${iconMedio(cb.medio_pago)} ${labelMedio(cb.medio_pago)}</span>
            <span class="cobro-monto">$${Number(cb.monto).toLocaleString('es-AR')}</span>
            ${cb.fecha_vencimiento_cheque ? `<span style="font-size:12px;color:#633806"><i class="ti ti-calendar" aria-hidden="true"></i> Vence cheque: ${formatFecha(cb.fecha_vencimiento_cheque)}</span>` : ''}
            ${cb.nota ? `<span style="font-size:12px;color:var(--color-text-secondary)"><i class="ti ti-note" aria-hidden="true"></i> ${cb.nota}</span>` : ''}
            <span style="font-size:12px;color:var(--color-text-tertiary)">${formatFechaHora(cb.created_at)}</span>
          </div>
          ${cb.foto_url ? `
            <div class="mdc-foto-wrap">
              <a href="${cb.foto_url}" target="_blank" class="btn-ver-doc foto">
                <i class="ti ti-photo" aria-hidden="true"></i> Ver comprobante
              </a>
              <img src="${cb.foto_url}" alt="Comprobante"
                style="width:100%;max-height:200px;object-fit:cover;border-radius:8px;margin-top:8px;cursor:pointer"
                onclick="window.open('${cb.foto_url}', '_blank')">
            </div>` : ''}
        </div>`).join('')
    : '<p class="vacio">Sin cobros registrados</p>'

  // Historial
  document.getElementById('mdc-historial').innerHTML = historial?.length
    ? historial.map(h => `
        <div class="historial-item">
          <div class="historial-icono">${iconAccion(h.accion)}</div>
          <div class="historial-info">
            <span class="historial-detalle">${h.detalle}</span>
            <span class="historial-quien">${formatFechaHora(h.created_at)}</span>
          </div>
        </div>`).join('')
    : '<p class="vacio">Sin historial</p>'

  // Botón según rol: cliente informa pago, admin/vendedor registra cobro
  const btnEl = document.getElementById('mdc-btn-cobrar')
  if (pendiente > 0.01) {
    if (rolUsuarioActual === 'cliente') {
      // El cliente solo puede informar pago, y solo si está facturado + tiene factura
      const etapasOk = ['facturado','enviado','recibido','cobrado'].includes(p.etapa)
      const tieneFactura = (docs && docs.length > 0)
      if (etapasOk && tieneFactura) {
        btnEl.innerHTML = `
          <button onclick="cerrarDetalleCob(); abrirInformarPago('${pedidoId}', '${(c?.razon_social || '').replace(/'/g,"\\'")}', ${pendiente})"
            class="btn-cobrar" style="width:100%;justify-content:center;padding:14px">
            <i class="ti ti-upload" aria-hidden="true"></i> Informar pago
          </button>`
      } else {
        btnEl.innerHTML = `
          <div style="text-align:center;padding:12px;font-size:13px;color:var(--color-text-tertiary);background:var(--color-background-secondary);border-radius:8px">
            <i class="ti ti-clock" aria-hidden="true"></i> Esperando factura para poder informar el pago
          </div>`
      }
    } else {
      // Admin/vendedor: registrar cobro
      btnEl.innerHTML = `
        <button onclick="abrirCobroModal('${pedidoId}')"
          class="btn-cobrar" style="width:100%;justify-content:center;padding:14px">
          <i class="ti ti-cash" aria-hidden="true"></i> Registrar cobro ($${pendiente.toLocaleString('es-AR')} pendiente)
        </button>`
    }
  } else {
    btnEl.innerHTML = ''
  }
}

function cerrarDetalleCob() {
  _detalleCobRequestId++  // invalida cualquier carga en curso de este modal
  const modal = document.getElementById('modal-detalle-cob')
  if (modal) modal.style.display = 'none'
  _detalleCobPedidoId = null
}

function abrirPDFDesdeCobranza() {
  if (_detalleCobPedidoId) descargarPDF(_detalleCobPedidoId)
}


// ── HELPERS COBRANZA ─────────────────────────────
function formatMonto(n) {
  return '$' + Number(n).toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 0 })
}


// ================================================
// LA CABAÑA — Módulo de Logística
// ================================================

let _envioActual = { pedidos: [] }

// ── CARGAR LOGÍSTICA ─────────────────────────────
async function cargarLogistica() {
  const rol = await cargarRolUsuario()
  const esCliente = rol === 'cliente'
  const esVendedor = rol === 'vendedor'

  const statsEl = document.getElementById('log-stats')

  // El cliente NO ve stats internas ni la pestaña "Por enviar"
  const pestPorEnviar = document.getElementById('log-pest-porenviar')
  if (esCliente) {
    if (statsEl) statsEl.style.display = 'none'
    if (pestPorEnviar) pestPorEnviar.style.display = 'none'
    // El cliente arranca en "Enviado"
    cambiarPestanaLog('enviado')
  } else {
    if (statsEl) statsEl.style.display = ''
    if (pestPorEnviar) pestPorEnviar.style.display = ''
    await renderStatsLogistica()
    cambiarPestanaLog('porenviar')
  }

  // Cargar contenido de las pestañas
  await Promise.all([
    renderPedidosParaEnviar(),
    renderEnviosPorEstado()
  ])
}

// Cambiar entre pestañas de logística
function cambiarPestanaLog(cual) {
  const tabs = ['porenviar', 'enviado', 'recibido']
  tabs.forEach(t => {
    const tab = document.getElementById('log-tab-' + t)
    const pest = document.getElementById('log-pest-' + t)
    if (tab) tab.style.display = (t === cual) ? 'block' : 'none'
    if (pest) pest.classList.toggle('activa', t === cual)
  })
}

// ── STATS ────────────────────────────────────────
async function renderStatsLogistica() {
  const hoy = new Date().toISOString().split('T')[0]

  const [{ data: enCamino }, { data: entregadosHoy }, { data: sinAsignar }] = await Promise.all([
    db.from('envios').select('id').eq('estado', 'en_camino'),
    db.from('pedidos').select('id').eq('etapa', 'recibido').gte('updated_at', hoy),
    db.from('pedidos').select('id').eq('etapa', 'facturado')
  ])

  document.getElementById('log-stats').innerHTML = `
    <div class="cob-stats-grid">
      <div class="cob-stat-card">
        <div class="cob-stat-label">En camino</div>
        <div class="cob-stat-num">${enCamino?.length || 0}</div>
        <div class="cob-stat-sub">envíos activos</div>
      </div>
      <div class="cob-stat-card">
        <div class="cob-stat-label">Entregados hoy</div>
        <div class="cob-stat-num">${entregadosHoy.length}</div>
        <div class="cob-stat-sub">pedidos</div>
      </div>
      <div class="cob-stat-card ${sinAsignar?.length > 0 ? 'rojo' : ''}">
        <div class="cob-stat-label">Sin asignar</div>
        <div class="cob-stat-num ${sinAsignar?.length > 0 ? 'rojo' : ''}">${sinAsignar?.length || 0}</div>
        <div class="cob-stat-sub ${sinAsignar?.length > 0 ? 'rojo' : ''}">pedidos facturados</div>
      </div>
    </div>`
}

// ── PEDIDOS LISTOS PARA ENVIAR ───────────────────
async function renderPedidosParaEnviar() {
  const { data: pedidos } = await db.from('pedidos')
    .select('id, numero, total, etapa, clientes(razon_social)')
    .eq('etapa', 'facturado')
    .order('created_at', { ascending: true })

  const el = document.getElementById('log-pedidos-para-enviar')

  // Actualizar badge "Por enviar"
  const bPor = document.getElementById('log-badge-porenviar')
  const cantPor = pedidos?.length || 0
  if (bPor) { bPor.textContent = cantPor; bPor.style.display = cantPor ? 'inline' : 'none' }

  if (!pedidos || pedidos.length === 0) {
    el.innerHTML = '<p class="vacio">No hay pedidos facturados pendientes de envío</p>'
    return
  }

  el.innerHTML = pedidos.map(p => {
    const enEnvio = _envioActual.pedidos.includes(p.id)
    return `
      <div class="log-pedido-card ${enEnvio ? 'seleccionado' : ''}" id="log-card-${p.id}">
        <div>
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
            <span style="font-size:14px;font-weight:500">#${p.numero} · ${p.clientes?.razon_social || '-'}</span>
            <span class="badge badge-azul">Facturado</span>
          </div>
          <div style="font-size:13px;color:var(--color-text-secondary)">
            $${Number(p.total).toLocaleString('es-AR')}
          </div>
        </div>
        ${enEnvio
          ? `<button onclick="quitarDeEnvio('${p.id}')" class="log-btn-quitar">
              <i class="ti ti-minus" aria-hidden="true"></i> Quitar
             </button>`
          : `<button onclick="agregarAEnvio('${p.id}')" class="log-btn-agregar">
              <i class="ti ti-plus" aria-hidden="true"></i> Agregar
             </button>`
        }
      </div>`
  }).join('')

  actualizarBotonesEnvio()
}

// ── GESTIÓN DEL NUEVO ENVÍO ──────────────────────
function agregarAEnvio(pedidoId) {
  if (!_envioActual.pedidos.includes(pedidoId)) {
    _envioActual.pedidos.push(pedidoId)
  }
  renderPedidosParaEnviar()
}

function quitarDeEnvio(pedidoId) {
  _envioActual.pedidos = _envioActual.pedidos.filter(id => id !== pedidoId)
  renderPedidosParaEnviar()
}

function actualizarBotonesEnvio() {
  const barra = document.getElementById('log-barra-envio')
  const cant  = _envioActual.pedidos.length
  if (!barra) return

  barra.style.display = cant > 0 ? 'flex' : 'none'
  barra.innerHTML = `
    <span style="font-size:14px;font-weight:500">
      <i class="ti ti-truck" style="margin-right:6px" aria-hidden="true"></i>
      ${cant} pedido${cant !== 1 ? 's' : ''} seleccionado${cant !== 1 ? 's' : ''}
    </span>
    <div style="display:flex;gap:8px">
      <button onclick="limpiarEnvioActual()" class="btn-cancelar">Cancelar</button>
      <button onclick="confirmarNuevoEnvio()" class="btn-enviado">
        <i class="ti ti-send" aria-hidden="true"></i> Confirmar salida
      </button>
    </div>`
}

function limpiarEnvioActual() {
  _envioActual = { pedidos: [] }
  renderPedidosParaEnviar()
}

async function confirmarNuevoEnvio() {
  if (_envioActual.pedidos.length === 0) {
    avisar('Agregá al menos un pedido al envío')
    return
  }
  // Abrir modal de observaciones en vez del prompt
  const obsEl = document.getElementById('me-observaciones')
  const modalEl = document.getElementById('modal-envio-obs')
  if (!obsEl || !modalEl) {
    // Fallback por si el modal no está en el HTML cargado
    const obs = prompt('Observaciones del envío (opcional):') || null
    return _crearEnvio(obs)
  }
  obsEl.value = ''
  modalEl.style.display = 'flex'
}

function cerrarModalEnvioObs() {
  const m = document.getElementById('modal-envio-obs')
  if (m) m.style.display = 'none'
}

async function confirmarEnvioConObs() {
  const obsEl = document.getElementById('me-observaciones')
  const obs = obsEl ? (obsEl.value.trim() || null) : null
  cerrarModalEnvioObs()
  return _crearEnvio(obs)
}

async function _crearEnvio(obs) {
  // Calcular totales del envío
  const { data: pedidosData } = await db.from('pedidos')
    .select('total').in('id', _envioActual.pedidos)
  const totalMonto = pedidosData?.reduce((s, p) => s + Number(p.total), 0) || 0

  // Crear envío
  const { data: envio, error } = await db.from('envios').insert({
    estado:         'en_camino',
    fecha_salida:   new Date().toISOString(),
    observaciones:  obs,
    creado_por:     usuarioActual.id,
    total_pedidos:  _envioActual.pedidos.length,
    total_monto:    totalMonto
  }).select().single()

  if (error) {
    console.error('Error envio:', error)
    avisar('Error al crear envío: ' + error.message + '\n\nCódigo: ' + error.code)
    return
  }
  if (!envio) { avisar('No se pudo crear el envío. Verificá que el SQL fue ejecutado.'); return }

  // Asociar pedidos al envío
  const items = _envioActual.pedidos.map(pid => ({
    envio_id:   envio.id,
    pedido_id:  pid,
    estado:     'pendiente'
  }))
  const { error: itemsErr } = await db.from('envio_pedidos').insert(items)
  if (itemsErr) {
    console.error('Error envio_pedidos:', itemsErr)
    avisar('Error al asociar pedidos: ' + itemsErr.message)
    return
  }

  // Actualizar etapa de cada pedido a "enviado" y notificar
  for (const pid of _envioActual.pedidos) {
    await db.from('pedidos').update({
      etapa:         'enviado',
      fecha_enviado: new Date().toISOString(),
      enviado_por:   usuarioActual.id
    }).eq('id', pid)

    await registrarHistorial(pid, 'estado_cambiado',
      `Pedido incluido en Envío #${envio.id.slice(-4).toUpperCase()} — Salida ${new Date().toLocaleString('es-AR')}`)

    // Notificación al cliente
    await notificarClienteEnvio(pid)
  }

  _envioActual = { pedidos: [] }
  avisar(`✅ Envío confirmado. Se notificó a ${items.length} cliente${items.length !== 1 ? 's' : ''}.`)
  await cargarLogistica()
}

async function notificarClienteEnvio(pedidoId) {
  const { data: p } = await db.from('pedidos')
    .select('cliente_id, numero').eq('id', pedidoId).single()
  if (!p?.cliente_id) return

  const { error } = await db.from('notificaciones').insert({
    cliente_id: p.cliente_id,
    tipo:       'envio',
    titulo:     '🚚 Tu pedido está en camino',
    mensaje:    `Tu pedido #${p.numero} salió para entrega. ¡Pronto lo tenés!`,
    leida:      false
  })
  if (error) console.warn('No se pudo notificar envío al cliente:', error.message)
}

// ── ENVÍOS por estado (pestañas Enviado / Recibido) ─────
async function renderEnviosPorEstado() {
  const clienteFiltro = await getClienteIdFiltro()
  const rol = await cargarRolUsuario()

  let envios = []

  if (clienteFiltro || rol === 'vendedor') {
    // Cliente/vendedor: solo envíos que contienen sus pedidos
    let qPed = db.from('pedidos').select('id')
    if (clienteFiltro) qPed = qPed.eq('cliente_id', clienteFiltro)
    else qPed = qPed.eq('vendedor_id', usuarioActual.id)
    const { data: misPedidos } = await qPed
    const misIds = (misPedidos || []).map(p => p.id)

    if (misIds.length > 0) {
      const { data: vinculos } = await db.from('envio_pedidos')
        .select('envio_id').in('pedido_id', misIds)
      const envioIds = [...new Set((vinculos || []).map(v => v.envio_id))]
      if (envioIds.length > 0) {
        const { data } = await db.from('envios').select('*')
          .in('id', envioIds).order('fecha_salida', { ascending: false }).limit(30)
        envios = data || []
      }
    }
  } else {
    const { data } = await db.from('envios').select('*')
      .order('fecha_salida', { ascending: false }).limit(30)
    envios = data || []
  }

  // Separar: Enviado = en_camino, Recibido = entregado
  const enviados  = envios.filter(e => e.estado === 'en_camino')
  const recibidos = envios.filter(e => e.estado !== 'en_camino')

  const rolLog = await cargarRolUsuario()
  const esClienteLog = rolLog === 'cliente'

  // Badges
  const bEnv = document.getElementById('log-badge-enviado')
  const bRec = document.getElementById('log-badge-recibido')
  if (bEnv) { bEnv.textContent = enviados.length; bEnv.style.display = enviados.length ? 'inline' : 'none' }
  if (bRec) { bRec.textContent = recibidos.length; bRec.style.display = recibidos.length ? 'inline' : 'none' }

  // Render pestaña Enviado
  const elEnv = document.getElementById('log-envios-enviado')
  if (elEnv) {
    if (enviados.length === 0) {
      elEnv.innerHTML = '<p class="vacio" style="padding:40px 20px;text-align:center">No hay envíos en camino</p>'
    } else if (esClienteLog) {
      elEnv.innerHTML = (await Promise.all(enviados.map(e => renderEnvioCardCliente(e, true)))).join('')
    } else {
      elEnv.innerHTML = enviados.map(e => renderEnvioCard(e, true)).join('')
    }
  }

  // Render pestaña Recibido
  const elRec = document.getElementById('log-envios-recibido')
  if (elRec) {
    if (recibidos.length === 0) {
      elRec.innerHTML = '<p class="vacio" style="padding:40px 20px;text-align:center">No hay envíos recibidos aún</p>'
    } else if (esClienteLog) {
      elRec.innerHTML = (await Promise.all(recibidos.map(e => renderEnvioCardCliente(e, false)))).join('')
    } else {
      elRec.innerHTML = recibidos.map(e => renderEnvioCard(e, false)).join('')
    }
  }

  // Cargar preview de pedidos (solo en la vista de empresa/vendedor)
  if (!esClienteLog) {
    for (const e of envios) {
      cargarPedidosPreview(e.id)
    }
  }
}

// Tarjeta compacta para el CLIENTE: muestra "Pedido #X" en vez de "Envío", con fecha/hora
async function renderEnvioCardCliente(envio, enCamino) {
  // Traer el/los pedido(s) del envío (para el cliente suele ser uno)
  const { data: items } = await db.from('envio_pedidos')
    .select('pedidos(id, numero, total, etapa, fecha_enviado, updated_at)')
    .eq('envio_id', envio.id)

  const peds = (items || []).map(i => i.pedidos).filter(Boolean)
  if (peds.length === 0) return ''

  return peds.map(p => {
    const recibido = p.etapa === 'recibido'
    const salida = envio.fecha_salida || p.fecha_enviado
    const colorBorde = enCamino ? '#0d8fd1' : '#1d9e75'
    const badge = recibido
      ? '<span style="background:#e6f6ee;color:#0f6b4d;font-size:10px;padding:2px 7px;border-radius:5px;font-weight:600">Entregado</span>'
      : '<span style="background:#e6f1fb;color:#0c447c;font-size:10px;padding:2px 7px;border-radius:5px;font-weight:600">En camino</span>'

    return `
    <div style="background:#fff;border:0.5px solid var(--color-border-tertiary);border-left:3px solid ${colorBorde};border-radius:10px;padding:12px 14px;margin-bottom:8px">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <div style="display:flex;align-items:center;gap:7px">
          <i class="ti ti-package" style="color:var(--color-marca);font-size:16px" aria-hidden="true"></i>
          <span style="font-size:13px;font-weight:600;color:var(--color-marca-oscuro)">Pedido #${p.numero}</span>
          ${badge}
        </div>
        <span style="font-size:13px;font-weight:600;color:var(--color-marca-oscuro)">$${Number(p.total).toLocaleString('es-AR')}</span>
      </div>
      <div style="font-size:11px;color:var(--color-text-tertiary);margin-top:5px;display:flex;gap:14px;flex-wrap:wrap">
        ${salida ? `<span><i class="ti ti-truck" style="font-size:12px" aria-hidden="true"></i> Salió: ${formatFechaHora(salida)}</span>` : ''}
        ${recibido && p.updated_at ? `<span><i class="ti ti-circle-check" style="font-size:12px" aria-hidden="true"></i> Recibido: ${formatFechaHora(p.updated_at)}</span>` : ''}
      </div>
      ${enCamino ? `<button onclick="marcarRecibido('${p.id}')" style="width:100%;margin-top:10px;background:var(--color-marca);color:#fff;border:none;border-radius:7px;padding:8px;font-size:12px;font-weight:600;cursor:pointer"><i class="ti ti-circle-check" aria-hidden="true"></i> Confirmar recepción</button>` : ''}
    </div>`
  }).join('')
}

async function marcarEnvioCompletado(envioId) {
  const { error } = await db.from('envios').update({ estado: 'entregado' }).eq('id', envioId)
  if (error) console.warn('No se pudo actualizar estado del envío:', error.message)
}

async function cargarPedidosPreview(envioId) {
  const { data: items } = await db.from('envio_pedidos')
    .select('pedidos(id, numero, etapa, clientes(razon_social))')
    .eq('envio_id', envioId)
  const el = document.getElementById(`pedidos-preview-${envioId}`)
  if (!el || !items) return

  const total     = items.length
  const entregados = items.filter(i => i.pedidos?.etapa === 'recibido').length
  const todosOk   = total > 0 && entregados === total

  // Actualizar badge del envío en base al estado real de los pedidos
  const badgeEl = document.getElementById(`badge-envio-${envioId}`)
  const cardEl  = document.getElementById(`log-envio-${envioId}`)
  if (badgeEl) {
    if (todosOk) {
      badgeEl.textContent = 'Entregado'
      badgeEl.className = 'badge badge-verde'
      if (cardEl) cardEl.style.borderLeftColor = '#1d9e75'
      // Actualizar en DB — probar 'entregado', si falla el estado se queda visual
      marcarEnvioCompletado(envioId)
    } else if (entregados > 0) {
      badgeEl.textContent = `${entregados}/${total} entregados`
      badgeEl.className = 'badge badge-amarillo'
    }
  }

  el.innerHTML = items.map(item => {
    const p = item.pedidos
    const pedidoId  = p?.id || ''
    const entregado = p?.etapa === 'recibido'
    return `<span class="log-pedido-pill ${entregado ? 'entregado' : ''}"
      style="cursor:pointer"
      onclick="event.stopPropagation(); abrirPedidoDesdeLogistica('${pedidoId}')"
      title="Ver detalle del pedido">
      <i class="ti ti-package" style="font-size:11px" aria-hidden="true"></i>
      Pedido #${p?.numero} · ${p?.clientes?.razon_social || '-'}
      ${entregado ? '<i class="ti ti-check" style="font-size:11px;color:#0f6e56" aria-hidden="true"></i>' : '<i class="ti ti-arrow-right" style="font-size:10px;opacity:0.5" aria-hidden="true"></i>'}
    </span>`
  }).join('')
}

function abrirPedidoDesdeLogistica(pedidoId) {
  if (!pedidoId) return
  mostrarSeccion('pedidos')
  // Pequeño delay para que la sección cargue antes de abrir el detalle
  setTimeout(() => abrirPedido(pedidoId), 150)
}

function renderEnvioCard(envio, activo) {
  const num = envio.numero || envio.id.slice(-4).toUpperCase()
  return `
    <div class="log-envio-card" id="log-envio-${envio.id}"
      onclick="toggleEnvioDetalle('${envio.id}')"
      style="border-left:3px solid ${activo ? '#e8b730' : '#1d9e75'};cursor:pointer">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:10px">
        <div>
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
            <i class="ti ti-truck" style="font-size:15px;color:${activo ? '#c8890a' : '#1d9e75'}" aria-hidden="true"></i>
            <span style="font-size:15px;font-weight:500">Envío #${num}</span>
            <span class="badge ${activo ? 'badge-amarillo' : 'badge-verde'}" id="badge-envio-${envio.id}">${activo ? 'En camino' : 'Entregado'}</span>
          </div>
          <div style="display:flex;gap:14px;font-size:12px;color:var(--color-text-secondary)">
            <span><i class="ti ti-calendar" style="font-size:12px" aria-hidden="true"></i> Salida: ${formatFechaHora(envio.fecha_salida)}</span>
            ${envio.total_pedidos ? `<span><i class="ti ti-package" style="font-size:12px" aria-hidden="true"></i> ${envio.total_pedidos} pedido${envio.total_pedidos !== 1 ? 's' : ''}</span>` : ''}
            ${envio.total_monto ? `<span><i class="ti ti-cash" style="font-size:12px" aria-hidden="true"></i> $${Number(envio.total_monto).toLocaleString('es-AR')}</span>` : ''}
          </div>
          ${envio.observaciones ? `<div style="font-size:12px;color:var(--color-text-tertiary);margin-top:4px"><i class="ti ti-note" aria-hidden="true"></i> ${envio.observaciones}</div>` : ''}
        </div>
        <div id="btn-detalle-${envio.id}"
          style="background:none;border:0.5px solid var(--color-border-tertiary);border-radius:8px;padding:6px 12px;font-size:12px;color:var(--color-text-secondary);display:flex;align-items:center;gap:4px;pointer-events:none">
          <span id="txt-detalle-${envio.id}">Ver pedidos</span>
          <i class="ti ti-chevron-down" id="chevron-${envio.id}" style="transition:transform 0.2s" aria-hidden="true"></i>
        </div>
      </div>

      <div id="pedidos-preview-${envio.id}" class="log-pedidos-preview"></div>

      <div id="detalle-envio-${envio.id}" onclick="event.stopPropagation()" style="display:none;margin-top:10px;padding-top:10px;border-top:0.5px solid var(--color-border-tertiary)">
        <div id="pedidos-envio-${envio.id}">
          <span style="color:var(--color-text-tertiary);font-size:13px">Cargando...</span>
        </div>
      </div>
    </div>`
}

async function toggleEnvioDetalle(envioId) {
  const el      = document.getElementById(`detalle-envio-${envioId}`)
  const chevron = document.getElementById(`chevron-${envioId}`)
  const txt     = document.getElementById(`txt-detalle-${envioId}`)
  if (!el) return

  const visible = el.style.display !== 'none'
  el.style.display = visible ? 'none' : 'block'
  if (chevron) chevron.style.transform = visible ? '' : 'rotate(180deg)'
  if (txt) txt.textContent = visible ? 'Ver pedidos' : 'Ocultar'

  if (!visible) {
    await cargarPedidosDeEnvio(envioId)
  }
}

async function cargarPedidosDeEnvio(envioId) {
  const { data: items, error } = await db.from('envio_pedidos')
    .select('envio_id, pedido_id, estado, pedidos(id, numero, etapa, clientes(razon_social, telefono))')
    .eq('envio_id', envioId)

  const el = document.getElementById(`pedidos-envio-${envioId}`)
  if (!el) return

  if (error) {
    el.innerHTML = '<p class="vacio">Error al cargar pedidos</p>'
    return
  }
  if (!items || items.length === 0) {
    el.innerHTML = '<p class="vacio">Sin pedidos</p>'
    return
  }

  // Traer historial de recepción para cada pedido en paralelo
  const pedidoIds = items.map(i => i.pedidos?.id).filter(Boolean)
  const historialesMap = {}
  if (pedidoIds.length > 0) {
    const { data: historiales } = await db.from('historial_pedido')
      .select('pedido_id, accion, detalle, created_at')
      .in('pedido_id', pedidoIds)
      .in('accion', ['recepcion_ok', 'recepcion_problema'])
      .order('created_at', { ascending: false })
    for (const h of (historiales || [])) {
      if (!historialesMap[h.pedido_id]) historialesMap[h.pedido_id] = h
    }
  }

  el.innerHTML = items.map(item => {
    const p         = item.pedidos
    const pedidoId  = p?.id || item.pedido_id || ''
    const entregado = p?.etapa === 'recibido'
    const tel       = p?.clientes?.telefono?.replace(/\D/g, '') || ''
    const recepcion = historialesMap[pedidoId]
    const hayProblema = recepcion?.accion === 'recepcion_problema'

    // Extraer URL de foto del detalle del historial
    let fotoUrl = null
    if (recepcion?.detalle) {
      const match = recepcion.detalle.match(/foto:\s*(https?:\/\/\S+)/)
      if (match) fotoUrl = match[1]
    }

    // Extraer descripción del problema
    let descripcionProblema = ''
    if (hayProblema && recepcion?.detalle) {
      const m = recepcion.detalle.match(/⚠️ Problema en recepción:\s*(.+?)(?:\s*\||\s*$)/)
      if (m) descripcionProblema = m[1]
    }

    return `
      <div style="background:var(--color-background-secondary);padding:12px;border-radius:8px;margin-bottom:8px;border-left:3px solid ${entregado ? (hayProblema ? '#ef9f27' : '#1d9e75') : 'transparent'}">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <div>
            <div style="font-size:13px;font-weight:500">#${p?.numero} · ${p?.clientes?.razon_social || '-'}</div>
          </div>
          <div style="display:flex;align-items:center;gap:8px">
            ${tel ? `<a href="${waLink(tel)}" target="_blank" onclick="event.stopPropagation()"
              style="width:32px;height:32px;border-radius:8px;border:0.5px solid #9fe1cb;background:#e1f5ee;color:#085041;display:flex;align-items:center;justify-content:center;text-decoration:none;">
              <i class="ti ti-brand-whatsapp" aria-hidden="true"></i>
            </a>` : ''}
            ${entregado
              ? hayProblema
                ? `<span class="badge badge-amarillo"><i class="ti ti-alert-triangle" aria-hidden="true"></i> Entregado c/problema</span>`
                : `<span class="badge badge-verde"><i class="ti ti-check" aria-hidden="true"></i> Entregado</span>`
              : `<span class="badge badge-amarillo">En camino</span>`
            }
          </div>
        </div>

        ${entregado && hayProblema ? `
          <div style="margin-top:10px;padding:10px;background:#faeeda;border-radius:8px;border:0.5px solid #ef9f27">
            <div style="font-size:12px;font-weight:600;color:#633806;margin-bottom:4px">
              <i class="ti ti-alert-triangle" aria-hidden="true"></i> Problema reportado:
            </div>
            <div style="font-size:12px;color:#633806">${descripcionProblema || 'Sin detalle'}</div>
            ${fotoUrl ? `<a href="${fotoUrl}" target="_blank" style="display:inline-flex;align-items:center;gap:4px;margin-top:8px;font-size:12px;color:#185fa5;text-decoration:none;">
              <i class="ti ti-photo" aria-hidden="true"></i> Ver foto de recepción
            </a>` : ''}
          </div>` : ''}

        ${entregado && !hayProblema && recepcion ? `
          <div style="margin-top:8px;font-size:11px;color:var(--color-text-tertiary);display:flex;align-items:center;gap:4px">
            <i class="ti ti-circle-check" style="color:#1d9e75" aria-hidden="true"></i>
            Todo en orden · ${formatFechaHora(recepcion.created_at)}
            ${fotoUrl ? `· <a href="${fotoUrl}" target="_blank" style="color:#185fa5;text-decoration:none;"><i class="ti ti-photo" aria-hidden="true"></i> foto</a>` : ''}
          </div>` : ''}

        ${!entregado && pedidoId && rolUsuarioActual === 'cliente' ? `
          <button onclick="event.stopPropagation(); marcarRecibido('${pedidoId}')"
            style="margin-top:10px;width:100%;background:#185fa5;color:white;border:none;padding:10px;border-radius:8px;font-size:13px;font-weight:500;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px">
            <i class="ti ti-circle-check" style="font-size:15px" aria-hidden="true"></i>
            Confirmar entrega del Pedido #${p?.numero}
          </button>` : ''}
        ${!entregado && pedidoId && rolUsuarioActual !== 'cliente' ? `
          <div style="margin-top:10px;font-size:12px;color:var(--color-text-tertiary);text-align:center;padding:8px;background:var(--color-background-secondary);border-radius:8px">
            <i class="ti ti-clock" aria-hidden="true"></i> Esperando que el cliente confirme la recepción
          </div>` : ''}
      </div>`
  }).join('')
}

async function cerrarEnvio(envioId) {
  const ok = await confirmar('¿Cerrar este envío? Se marcará como completado.', 'Cerrar envío')
  if (!ok) return
  await marcarEnvioCompletado(envioId)
  await cargarLogistica()
}


// ================================================
// SISTEMA DE ALERTAS — Problemas de recepción
// ================================================

let _alertasInterval = null

async function iniciarSistemaAlertas() {
  await cargarAlertas()
  // Polling cada 60s para nuevas alertas
  if (_alertasInterval) clearInterval(_alertasInterval)
  _alertasInterval = setInterval(cargarAlertas, 60000)
}

async function cargarAlertas() {
  const rol    = await cargarRolUsuario()
  const esAdmin = rol === 'admin' || rol === 'empresa'

  let alertas = []

  if (esAdmin) {
    // Admin ve todas las alertas de notificaciones_admin no respondidas
    const { data } = await db.from('notificaciones_admin')
      .select('*, pedidos(numero, clientes(razon_social))')
      .eq('leida', false)
      .order('created_at', { ascending: false })
    alertas = data || []
  } else {
    // Vendedor/cliente ve sus propias notificaciones no leídas
    const { data } = await db.from('notificaciones')
      .select('*')
      .eq('cliente_id', usuarioActual.id)
      .eq('leida', false)
      .order('created_at', { ascending: false })
    alertas = data || []
  }

  actualizarCampana(alertas.length)
  // El badge de Reclamos cuenta solo los reclamos (tipo problema_*), no pedidos nuevos ni pagos
  const soloReclamos = alertas.filter(a => {
    const t = a.tipo || ''
    return t.startsWith('problema_') || (!a.tipo && a.mensaje && a.mensaje.toLowerCase().includes('problema'))
  })
  actualizarBadgeProblemas(soloReclamos.length)
  return alertas
}

function actualizarCampana(count) {
  const badge = document.getElementById('campana-badge')
  const btn   = document.getElementById('btn-campana')
  if (!badge || !btn) return
  if (count > 0) {
    badge.textContent = count > 9 ? '9+' : count
    badge.style.display = 'flex'
    btn.style.animation = 'shake 0.5s ease'
    setTimeout(() => { if (btn) btn.style.animation = '' }, 500)
  } else {
    badge.style.display = 'none'
  }
}

async function togglePanelAlertas() {
  mostrarSeccion('problemas')
}

async function renderPanelAlertas() {
  const panel = document.getElementById('panel-alertas-contenido')
  if (!panel) return
  panel.innerHTML = '<p style="color:var(--color-text-tertiary);font-size:13px;padding:8px">Cargando...</p>'

  const rol     = await cargarRolUsuario()
  const esAdmin = rol === 'admin' || rol === 'empresa'
  const alertas = await cargarAlertas()

  if (alertas.length === 0) {
    panel.innerHTML = `<div style="text-align:center;padding:32px 16px;color:var(--color-text-tertiary)">
      <i class="ti ti-bell-off" style="font-size:32px;display:block;margin-bottom:8px" aria-hidden="true"></i>
      Sin alertas pendientes
    </div>`
    return
  }

  panel.innerHTML = alertas.map(a => {
    const pedidoNum = a.pedidos?.numero || a.pedido_id?.slice(-4) || '?'
    const cliente   = a.pedidos?.clientes?.razon_social || ''
    const mensaje   = a.mensaje || a.titulo || ''
    const pedidoId  = a.pedido_id || ''
    const alertaId  = a.id
    const tabla     = esAdmin ? 'notificaciones_admin' : 'notificaciones'

    return `
      <div id="alerta-${alertaId}" style="padding:14px;border-bottom:0.5px solid var(--color-border-tertiary)">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:8px">
          <div>
            <div style="font-size:13px;font-weight:600;color:#633806"><i class="ti ti-alert-triangle" aria-hidden="true"></i> Pedido #${pedidoNum}${cliente ? ' · ' + cliente : ''}</div>
            <div style="font-size:12px;color:var(--color-text-secondary);margin-top:3px">${mensaje}</div>
            <div style="font-size:11px;color:var(--color-text-tertiary);margin-top:3px">${formatFechaHora(a.created_at)}</div>
          </div>
          <button onclick="verPedidoDesdeAlerta('${pedidoId}')"
            style="white-space:nowrap;background:none;border:0.5px solid var(--color-border-tertiary);border-radius:6px;padding:4px 8px;font-size:11px;cursor:pointer;color:var(--color-text-secondary)">
            Ver pedido
          </button>
        </div>

        <!-- Acciones -->
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px">
          <button onclick="accionAlerta('${alertaId}','${pedidoId}','${tabla}','credito')"
            style="background:#e1f5ee;color:#085041;border:0.5px solid #9fe1cb;border-radius:6px;padding:5px 10px;font-size:11px;cursor:pointer;display:flex;align-items:center;gap:4px">
            <i class="ti ti-coins" aria-hidden="true"></i> Generar crédito
          </button>
          <button onclick="accionAlerta('${alertaId}','${pedidoId}','${tabla}','reenvio')"
            style="background:#e8f0fe;color:#1a56db;border:0.5px solid #a4cafe;border-radius:6px;padding:5px 10px;font-size:11px;cursor:pointer;display:flex;align-items:center;gap:4px">
            <i class="ti ti-truck" aria-hidden="true"></i> Reenviar producto
          </button>
          <button onclick="accionAlerta('${alertaId}','${pedidoId}','${tabla}','sin_accion')"
            style="background:#f3f4f6;color:#6b7280;border:0.5px solid #d1d5db;border-radius:6px;padding:5px 10px;font-size:11px;cursor:pointer;display:flex;align-items:center;gap:4px">
            <i class="ti ti-check" aria-hidden="true"></i> Sin acción necesaria
          </button>
        </div>

        <!-- Respuesta con comentario -->
        <div style="display:flex;gap:6px">
          <input id="resp-${alertaId}" type="text" placeholder="Agregar comentario..."
            style="flex:1;padding:7px 10px;border:0.5px solid var(--color-border-tertiary);border-radius:6px;font-size:12px"
            onkeydown="if(event.key==='Enter') responderAlerta('${alertaId}','${pedidoId}','${tabla}')">
          <button onclick="responderAlerta('${alertaId}','${pedidoId}','${tabla}')"
            style="background:#185fa5;color:white;border:none;border-radius:6px;padding:7px 12px;font-size:12px;cursor:pointer">
            Enviar
          </button>
        </div>
      </div>`
  }).join('')
}

async function accionAlerta(alertaId, pedidoId, tabla, accion) {
  const labels = {
    credito:    '💰 Crédito generado para el cliente',
    reenvio:    '🚚 Se programó reenvío del producto',
    sin_accion: '✅ Revisado — sin acción necesaria'
  }
  const label = labels[accion] || accion

  // Registrar en historial del pedido
  if (pedidoId) {
    await db.from('historial_pedido').insert({
      pedido_id:  pedidoId,
      usuario_id: usuarioActual?.id,
      accion:     'resolucion_problema',
      detalle:    label
    })
  }

  // Marcar alerta como leída/resuelta
  await db.from(tabla).update({ leida: true, respuesta: label }).eq('id', alertaId)

  // Quitar del panel
  const el = document.getElementById(`alerta-${alertaId}`)
  if (el) {
    el.style.opacity = '0'
    el.style.transition = 'opacity 0.3s'
    setTimeout(() => { el.remove(); renderPanelAlertas() }, 300)
  }

  await cargarAlertas()
}

async function responderAlerta(alertaId, pedidoId, tabla) {
  const input = document.getElementById(`resp-${alertaId}`)
  const comentario = input?.value.trim()
  if (!comentario) return

  // Guardar en historial
  if (pedidoId) {
    await db.from('historial_pedido').insert({
      pedido_id:  pedidoId,
      usuario_id: usuarioActual?.id,
      accion:     'resolucion_problema',
      detalle:    `💬 Respuesta: ${comentario}`
    })
  }

  // Marcar como leída con la respuesta
  await db.from(tabla).update({ leida: true, respuesta: comentario }).eq('id', alertaId)

  const el = document.getElementById(`alerta-${alertaId}`)
  if (el) {
    el.style.opacity = '0'
    el.style.transition = 'opacity 0.3s'
    setTimeout(() => { el.remove(); renderPanelAlertas() }, 300)
  }

  await cargarAlertas()
}

function verPedidoDesdeAlerta(pedidoId) {
  if (!pedidoId) return
  document.getElementById('panel-alertas').style.display = 'none'
  mostrarSeccion('pedidos')
  setTimeout(() => abrirPedido(pedidoId), 150)
}

// Cerrar panel al hacer click afuera
document.addEventListener('click', (e) => {
  const panel = document.getElementById('panel-alertas')
  const btn   = document.getElementById('btn-campana')
  if (panel && btn && !panel.contains(e.target) && !btn.contains(e.target)) {
    panel.style.display = 'none'
  }
})


// ================================================
// SECCIÓN PROBLEMAS DE RECEPCIÓN
// ================================================

let _tabProblemasActual = 'pendientes'

async function cargarProblemas() {
  _tabProblemasActual = 'pendientes'
  resetTabsProblemas()
  await Promise.all([
    cargarPendientes(),
    cargarResueltos()
  ])
}

function switchTabProblemas(tab) {
  _tabProblemasActual = tab
  resetTabsProblemas()
  document.getElementById('problemas-pendientes-lista').style.display = tab === 'pendientes' ? 'block' : 'none'
  document.getElementById('problemas-resueltos-lista').style.display  = tab === 'resueltos'  ? 'block' : 'none'
}

function resetTabsProblemas() {
  const activo   = 'padding:10px 20px;border:none;background:none;font-size:13px;font-weight:600;cursor:pointer;color:#185fa5;border-bottom:2px solid #185fa5;margin-bottom:-2px'
  const inactivo = 'padding:10px 20px;border:none;background:none;font-size:13px;font-weight:500;cursor:pointer;color:var(--color-text-secondary)'
  document.getElementById('tab-pendientes').style.cssText = _tabProblemasActual === 'pendientes' ? activo : inactivo
  document.getElementById('tab-resueltos').style.cssText  = _tabProblemasActual === 'resueltos'  ? activo : inactivo
  document.getElementById('problemas-pendientes-lista').style.display = _tabProblemasActual === 'pendientes' ? 'block' : 'none'
  document.getElementById('problemas-resueltos-lista').style.display  = _tabProblemasActual === 'resueltos'  ? 'block' : 'none'
}

// ════════════════════════════════════════════════
// SISTEMA DE RECLAMOS (3 tipos: recepción, producto, cobranza)
// ════════════════════════════════════════════════

// Etiquetas de tipo de reclamo
const TIPO_RECLAMO = {
  problema_recepcion: { label: 'Recepción', icono: '📦', color: '#ba7517', bg: '#faeeda' },
  problema_producto:  { label: 'Producto',  icono: '⚠️', color: '#a32d2d', bg: '#fcebeb' },
  problema_cobranza:  { label: 'Cobranza',  icono: '💰', color: '#1a56db', bg: '#e8f0fe' }
}

function tipoReclamoInfo(tipo) {
  return TIPO_RECLAMO[tipo] || { label: 'Reclamo', icono: '📋', color: '#6b7280', bg: '#f3f4f6' }
}
// Solo para mostrar el badge en pantalla — el emoji de TIPO_RECLAMO.icono se sigue usando tal cual al guardar el reclamo en la base
const TIPO_RECLAMO_ICONO_UI = {
  problema_recepcion: 'ti-package',
  problema_producto:  'ti-alert-triangle',
  problema_cobranza:  'ti-coin'
}
function tipoReclamoIconoUI(tipo) {
  return TIPO_RECLAMO_ICONO_UI[tipo] || 'ti-file-text'
}

// Trae todos los reclamos (pendientes o resueltos) filtrados por rol
async function _traerReclamos(resueltos) {
  const clienteFiltro = await getClienteIdFiltro()
  const rolP = await cargarRolUsuario()

  const { data: notifs } = await db.from('notificaciones_admin')
    .select('*, pedidos(id, numero, cliente_id, vendedor_id, clientes(razon_social, telefono))')
    .order('created_at', { ascending: false })
    .limit(200)

  // Solo los que son reclamos (tipo problema_*)
  let lista = (notifs || []).filter(n => {
    const t = n.tipo || ''
    return t.startsWith('problema_') ||
      (!n.tipo && n.mensaje && n.mensaje.toLowerCase().includes('problema'))
  })

  // Filtrar por estado pendiente/resuelto
  lista = lista.filter(n => {
    const esResuelto = n.estado_problema === 'resuelto' || n.leida === true
    return resueltos ? esResuelto : !esResuelto
  })

  // Filtrar por rol
  if (clienteFiltro) {
    lista = lista.filter(n => n.pedidos?.cliente_id === clienteFiltro)
  } else if (rolP === 'vendedor') {
    lista = lista.filter(n => n.pedidos?.vendedor_id === usuarioActual.id)
  }

  return lista
}

// Extrae descripción y foto del detalle/mensaje
function _parseReclamo(n) {
  let descripcion = n.mensaje || ''
  // Limpiar prefijos comunes
  descripcion = descripcion
    .replace(/^⚠️\s*Problema en recepción:\s*/i, '')
    .replace(/^⚠️\s*/, '')
    .replace(/\s*\|\s*foto:.*$/i, '')
    .trim()
  let fotoUrl = n.foto_url || null
  if (!fotoUrl && n.mensaje) {
    const m = n.mensaje.match(/foto:\s*(https?:\/\/\S+)/)
    if (m) fotoUrl = m[1].trim()
  }
  return { descripcion, fotoUrl }
}

// ¿El usuario actual puede marcar resuelto este reclamo? (solo quien lo creó)
async function _puedeResolver(n) {
  const rol = await cargarRolUsuario()
  // Admin/empresa pueden cerrar los que ellos reportaron
  if (n.reportado_por) return n.reportado_por === usuarioActual.id
  // Compatibilidad con reclamos viejos sin reportado_por:
  // si es admin, puede; si es cliente y el reclamo es de su pedido, puede
  if (rol === 'admin' || rol === 'empresa') return true
  return false
}

async function cargarPendientes() {
  const el = document.getElementById('problemas-pendientes-lista')
  el.innerHTML = '<p style="color:var(--color-text-tertiary);font-size:13px">Cargando...</p>'

  const reclamos = await _traerReclamos(false)
  const rol = await cargarRolUsuario()

  actualizarBadgeProblemas(reclamos.length)

  if (reclamos.length === 0) {
    el.innerHTML = `
      <div style="text-align:center;padding:60px 20px;color:var(--color-text-tertiary)">
        <i class="ti ti-circle-check" style="font-size:48px;display:block;margin-bottom:12px;color:#1d9e75" aria-hidden="true"></i>
        <div style="font-size:15px;font-weight:500;color:#085041">Sin reclamos pendientes</div>
        <div style="font-size:13px;margin-top:4px">Todo en orden por ahora</div>
      </div>`
    return
  }

  const cards = []
  for (const n of reclamos) {
    const info = tipoReclamoInfo(n.tipo)
    const { descripcion, fotoUrl } = _parseReclamo(n)
    const pedido = n.pedidos
    const tel = pedido?.clientes?.telefono?.replace(/\D/g, '') || ''
    const puedeResolver = await _puedeResolver(n)
    const yaRespondido = !!n.respuesta_solucion
    const quienReporto = n.reportado_por_rol
      ? ({admin:'la empresa', empresa:'la empresa', vendedor:'el vendedor', cliente:'el cliente'}[n.reportado_por_rol] || n.reportado_por_rol)
      : 'el cliente'

    cards.push(`
      <div class="problema-card" id="prob-${n.id}">
        <div class="problema-header">
          <div>
            <div class="problema-titulo">
              <span class="badge" style="font-size:11px;background:${info.bg};color:${info.color}"><i class="ti ${tipoReclamoIconoUI(n.tipo)}" aria-hidden="true"></i> ${info.label}</span>
              <span style="font-weight:600">Pedido #${pedido?.numero || '?'}</span>
              <span style="color:var(--color-text-secondary)">·</span>
              <span>${pedido?.clientes?.razon_social || '-'}</span>
            </div>
            <div style="font-size:12px;color:var(--color-text-tertiary);margin-top:4px">
              Reportado por ${quienReporto} · ${formatFechaHora(n.created_at)}
            </div>
          </div>
          <div style="display:flex;gap:8px;align-items:center">
            ${tel && rol !== 'cliente' ? `<a href="${waLink(tel)}" target="_blank" style="width:32px;height:32px;border-radius:8px;border:0.5px solid #9fe1cb;background:#e1f5ee;color:#085041;display:flex;align-items:center;justify-content:center;text-decoration:none"><i class="ti ti-brand-whatsapp" aria-hidden="true"></i></a>` : ''}
            ${pedido?.id ? `<button onclick="verPedidoDesdeAlerta('${pedido.id}')" style="background:none;border:0.5px solid var(--color-border-tertiary);border-radius:8px;padding:6px 12px;font-size:12px;cursor:pointer;color:var(--color-text-secondary);display:flex;align-items:center;gap:4px"><i class="ti ti-external-link" aria-hidden="true"></i> Ver pedido</button>` : ''}
          </div>
        </div>

        <!-- Descripción -->
        <div class="problema-descripcion">
          <div style="font-size:12px;font-weight:600;color:${info.color};margin-bottom:6px;display:flex;align-items:center;gap:6px">
            <i class="ti ti-message-report" aria-hidden="true"></i> Descripción del reclamo
          </div>
          <p style="font-size:13px;margin:0;color:var(--color-text-primary);line-height:1.5">${descripcion || 'Sin descripción'}</p>
        </div>

        <!-- Foto -->
        ${fotoUrl ? `
          <div style="margin-bottom:16px">
            <button onclick="abrirFotoProblema('${fotoUrl}')" style="background:#185fa5;color:white;border:none;border-radius:8px;padding:8px 16px;font-size:12px;font-weight:500;cursor:pointer;display:flex;align-items:center;gap:6px">
              <i class="ti ti-photo-search" aria-hidden="true"></i> Ver foto adjunta
            </button>
          </div>` : ''}

        <!-- Respuesta/solución -->
        ${yaRespondido ? `
          <div style="background:#e1f5ee;border-radius:8px;padding:12px;margin-bottom:14px">
            <div style="font-size:11px;font-weight:600;color:#085041;margin-bottom:4px">RESPUESTA DE LA EMPRESA</div>
            <p style="font-size:13px;margin:0;color:#085041;line-height:1.5">${n.respuesta_solucion}</p>
          </div>` : ''}

        <!-- Acciones según rol -->
        <div style="border-top:0.5px solid var(--color-border-tertiary);padding-top:14px">
          ${_accionesReclamo(n, puedeResolver, yaRespondido, rol)}
        </div>
      </div>`)
  }
  el.innerHTML = cards.join('')
}

// Genera los botones/inputs de acción según quién mira y el estado
function _accionesReclamo(n, puedeResolver, yaRespondido, rol) {
  const esElQueReporto = puedeResolver
  // Si soy el que reportó: puedo marcar resuelto (si ya me respondieron o cuando quiera)
  // Si NO soy el que reportó (la otra parte): puedo responder con una solución
  let html = ''

  if (!esElQueReporto) {
    // La otra parte responde con la solución
    html += `
      <div style="font-size:12px;font-weight:600;color:var(--color-text-secondary);margin-bottom:8px">
        <i class="ti ti-tool" aria-hidden="true"></i> Responder con una solución
      </div>
      <div style="display:flex;gap:8px">
        <input id="resp-${n.id}" type="text" placeholder="Escribí la solución para el cliente..."
          value="${(n.respuesta_solucion||'').replace(/"/g,'&quot;')}"
          style="flex:1;padding:9px 12px;border:0.5px solid var(--color-border-tertiary);border-radius:8px;font-size:13px"
          onkeydown="if(event.key==='Enter') responderReclamo('${n.id}')">
        <button onclick="responderReclamo('${n.id}')"
          style="background:#185fa5;color:white;border:none;border-radius:8px;padding:9px 16px;font-size:13px;font-weight:500;cursor:pointer">
          ${yaRespondido ? 'Actualizar' : 'Responder'}
        </button>
      </div>`
  } else {
    // El que reportó: marca resuelto
    html += `
      <div style="display:flex;gap:8px;align-items:center">
        <span style="font-size:12px;color:var(--color-text-tertiary);flex:1">
          ${yaRespondido ? 'Si tu reclamo está solucionado, marcalo como resuelto.' : 'Esperando respuesta de la empresa...'}
        </span>
        <button onclick="marcarReclamoResuelto('${n.id}')"
          style="background:#1d9e75;color:white;border:none;border-radius:8px;padding:9px 16px;font-size:13px;font-weight:600;cursor:pointer;display:flex;align-items:center;gap:6px">
          <i class="ti ti-check" aria-hidden="true"></i> Marcar resuelto
        </button>
      </div>`
  }
  return html
}

// La otra parte responde con una solución
async function responderReclamo(notifId) {
  const input = document.getElementById(`resp-${notifId}`)
  const texto = input?.value.trim()
  if (!texto) { avisar('Escribí la solución'); return }

  const { error } = await db.from('notificaciones_admin')
    .update({ respuesta_solucion: texto, respondido_por: usuarioActual.id })
    .eq('id', notifId)
  if (error) { avisar('Error al responder: ' + error.message); return }

  // Notificar al que reportó (si fue el cliente)
  const { data: n } = await db.from('notificaciones_admin')
    .select('reportado_por, reportado_por_rol, pedido_id, pedidos(numero, cliente_id)')
    .eq('id', notifId).single()
  if (n?.reportado_por_rol === 'cliente' && n?.pedidos?.cliente_id) {
    await db.from('notificaciones').insert({
      cliente_id: n.pedidos.cliente_id,
      tipo: 'reclamo_respondido',
      titulo: 'Respuesta a tu reclamo',
      mensaje: `La empresa respondió tu reclamo del pedido #${n.pedidos.numero}. Revisalo.`,
      leida: false
    })
  }

  avisar('✅ Respuesta enviada')
  await Promise.all([cargarPendientes(), cargarResueltos()])
}

// El que reportó marca el reclamo como resuelto
async function marcarReclamoResuelto(notifId) {
  if (!await confirmar('¿Confirmás que el reclamo está resuelto?', 'Sí, resuelto')) return

  const { error } = await db.from('notificaciones_admin')
    .update({ estado_problema: 'resuelto', leida: true })
    .eq('id', notifId)
  if (error) { avisar('Error: ' + error.message); return }

  await Promise.all([cargarPendientes(), cargarResueltos(), cargarAlertas()])
}

async function cargarResueltos() {
  const el = document.getElementById('problemas-resueltos-lista')
  el.innerHTML = '<p style="color:var(--color-text-tertiary);font-size:13px">Cargando...</p>'

  const reclamos = await _traerReclamos(true)

  if (reclamos.length === 0) {
    el.innerHTML = '<p style="color:var(--color-text-tertiary);font-size:13px;padding:20px 0">Sin reclamos resueltos aún</p>'
    return
  }

  el.innerHTML = reclamos.map(n => {
    const info = tipoReclamoInfo(n.tipo)
    const { descripcion, fotoUrl } = _parseReclamo(n)
    const pedido = n.pedidos
    return `
      <div class="problema-card" style="opacity:0.9">
        <div class="problema-header">
          <div>
            <div class="problema-titulo">
              <span class="badge badge-verde" style="font-size:11px"><i class="ti ti-circle-check" aria-hidden="true"></i> Resuelto</span>
              <span class="badge" style="font-size:11px;background:${info.bg};color:${info.color}"><i class="ti ${tipoReclamoIconoUI(n.tipo)}" aria-hidden="true"></i> ${info.label}</span>
              <span style="font-weight:600">Pedido #${pedido?.numero || '?'}</span>
              <span style="color:var(--color-text-secondary)">·</span>
              <span>${pedido?.clientes?.razon_social || '-'}</span>
            </div>
            <div style="font-size:12px;color:var(--color-text-tertiary);margin-top:4px">
              Reportado: ${formatFechaHora(n.created_at)}
            </div>
          </div>
          ${pedido?.id ? `<button onclick="verPedidoDesdeAlerta('${pedido.id}')" style="background:none;border:0.5px solid var(--color-border-tertiary);border-radius:8px;padding:6px 12px;font-size:12px;cursor:pointer;color:var(--color-text-secondary);display:flex;align-items:center;gap:4px"><i class="ti ti-external-link" aria-hidden="true"></i> Ver pedido</button>` : ''}
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px">
          <div class="problema-descripcion" style="margin-bottom:0">
            <div style="font-size:11px;font-weight:600;color:var(--color-text-tertiary);margin-bottom:4px">RECLAMO</div>
            <p style="font-size:13px;margin:0;line-height:1.5">${descripcion || '-'}</p>
          </div>
          ${n.respuesta_solucion ? `
          <div style="background:#e1f5ee;border-radius:8px;padding:12px">
            <div style="font-size:11px;font-weight:600;color:#085041;margin-bottom:4px">SOLUCIÓN</div>
            <p style="font-size:13px;margin:0;color:#085041;line-height:1.5">${n.respuesta_solucion}</p>
          </div>` : ''}
        </div>

        ${fotoUrl ? `<button onclick="abrirFotoProblema('${fotoUrl}')" style="background:none;border:0.5px solid var(--color-border-tertiary);border-radius:8px;padding:6px 12px;font-size:12px;cursor:pointer;color:var(--color-text-secondary);display:flex;align-items:center;gap:4px"><i class="ti ti-photo" aria-hidden="true"></i> Ver foto</button>` : ''}
      </div>`
  }).join('')
}

function abrirFotoProblema(url) {
  // Crear lightbox simple
  const overlay = document.createElement('div')
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.85);z-index:9999;display:flex;align-items:center;justify-content:center;cursor:zoom-out'
  overlay.onclick = () => overlay.remove()

  const isImage = url.match(/\.(jpg|jpeg|png|gif|webp)(\?|$)/i)

  overlay.innerHTML = isImage
    ? `<div style="position:relative;max-width:90vw;max-height:90vh">
        <img src="${url}" style="max-width:90vw;max-height:85vh;border-radius:8px;object-fit:contain;box-shadow:0 20px 60px rgba(0,0,0,0.5)">
        <a href="${url}" target="_blank" download onclick="event.stopPropagation()"
          style="position:absolute;top:8px;right:8px;background:rgba(0,0,0,0.6);color:white;border-radius:8px;padding:6px 12px;font-size:12px;text-decoration:none;display:flex;align-items:center;gap:4px">
          <i class="ti ti-download"></i> Descargar
        </a>
        <div style="text-align:center;color:rgba(255,255,255,0.5);font-size:12px;margin-top:8px">Click para cerrar</div>
      </div>`
    : `<div style="background:white;border-radius:12px;padding:24px;text-align:center">
        <i class="ti ti-file" style="font-size:48px;color:#185fa5;display:block;margin-bottom:12px"></i>
        <p style="margin:0 0 16px;font-size:14px">Archivo adjunto</p>
        <a href="${url}" target="_blank"
          style="background:#185fa5;color:white;border-radius:8px;padding:10px 20px;font-size:13px;text-decoration:none;display:inline-flex;align-items:center;gap:6px">
          <i class="ti ti-external-link"></i> Abrir archivo
        </a>
      </div>`

  document.body.appendChild(overlay)
}

function actualizarBadgeProblemas(count) {
  const badge    = document.getElementById('nav-problemas-badge')
  const tabBadge = document.getElementById('badge-tab-pendientes')
  if (badge) {
    badge.textContent = count
    badge.style.display = count > 0 ? 'inline' : 'none'
  }
  if (tabBadge) {
    tabBadge.textContent = count
    tabBadge.style.display = count > 0 ? 'inline' : 'none'
  }
  // Actualizar campana también
  actualizarCampana(count)
}


// ================================================
// NAVEGACIÓN MÓVIL — Barra inferior
// ================================================
function navMovil(seccion) {
  // Cerrar la hoja "Más" si está abierta
  const sheet = document.getElementById('mobile-more-sheet')
  if (sheet) sheet.classList.remove('abierta')

  // Navegar normalmente
  mostrarSeccion(seccion)

  // Actualizar estado activo de la barra inferior
  document.querySelectorAll('.bottom-nav-btn').forEach(b => b.classList.remove('activo'))
  const btn = document.getElementById('bnav-' + seccion)
  if (btn) {
    btn.classList.add('activo')
  } else {
    // Secciones dentro de "Más" (problemas, clientes, productos) marcan el botón Más
    document.getElementById('bnav-mas')?.classList.add('activo')
  }
}

function toggleMobileMore() {
  const sheet = document.getElementById('mobile-more-sheet')
  if (sheet) sheet.classList.toggle('abierta')
}

// Cerrar hoja "Más" al tocar afuera
document.addEventListener('click', (e) => {
  const sheet = document.getElementById('mobile-more-sheet')
  const btnMas = document.getElementById('bnav-mas')
  if (sheet && sheet.classList.contains('abierta') &&
      !sheet.contains(e.target) && !btnMas?.contains(e.target)) {
    sheet.classList.remove('abierta')
  }
})

// Sincronizar badge de problemas — ahora sobre "Más" y en el item de la hoja
const _origActualizarBadge = typeof actualizarBadgeProblemas === 'function' ? actualizarBadgeProblemas : null
actualizarBadgeProblemas = function(count) {
  if (_origActualizarBadge) _origActualizarBadge(count)
  // Badge sobre el botón "Más" de la barra inferior
  const masBadge = document.getElementById('bnav-mas-badge')
  if (masBadge) {
    masBadge.textContent = count > 9 ? '9+' : count
    masBadge.style.display = count > 0 ? 'flex' : 'none'
  }
  // Badge en el item "Problemas" dentro de la hoja Más
  const moreBadge = document.getElementById('more-problemas-badge')
  if (moreBadge) {
    moreBadge.textContent = count
    moreBadge.style.display = count > 0 ? 'inline' : 'none'
  }
}


// ================================================
// SECCIÓN REPORTES
// ================================================
let _repPeriodo = 'mes'
let _repTipo    = 'cliente'
let _repSelId   = null        // id de cliente/vendedor seleccionado (null = todos)
let _repSelNombre = 'Todos'
let _repData    = []          // datos actuales para exportar
let _repTitulo  = ''
let _repSelectorCache = []
let _pagosVista = 'pendientes'   // 'pendientes' | 'confirmados' (reporte de Pagos / rendición)
let _repTarget = 'rep-contenido' // dónde dibuja el reporte (Reportes o Cobranza)

async function cargarReportes() {
  _repTarget = 'rep-contenido'
  _repPeriodo = 'mes'; _repTipo = 'cliente'; _repSelId = null; _repSelNombre = 'Todos'
  // El vendedor no ve el reporte de Vendedor (info de todo el equipo)
  const rolRep = await cargarRolUsuario()
  const repTabVend = document.getElementById('rep-tab-vendedor')
  if (repTabVend) repTabVend.style.display = (rolRep === 'vendedor') ? 'none' : ''
  // reset chips
  document.querySelectorAll('.rep-per-chip').forEach(c => c.classList.toggle('activo', c.dataset.per === 'mes'))
  document.querySelectorAll('.rep-tab-btn').forEach(c => c.classList.toggle('activo', c.dataset.rep === 'cliente'))
  document.getElementById('rep-fechas-custom').style.display = 'none'
  await cargarReporte()
}

function getRepRango() {
  const hoy = new Date()
  let desde, hasta
  if (_repPeriodo === 'mes') {
    desde = new Date(hoy.getFullYear(), hoy.getMonth(), 1)
    hasta = new Date()
  } else if (_repPeriodo === 'mes_ant') {
    desde = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1)
    hasta = new Date(hoy.getFullYear(), hoy.getMonth(), 0, 23, 59, 59)
  } else if (_repPeriodo === '3meses') {
    desde = new Date(hoy.getFullYear(), hoy.getMonth() - 2, 1)
    hasta = new Date()
  } else { // custom
    const d = document.getElementById('rep-fecha-desde').value
    const h = document.getElementById('rep-fecha-hasta').value
    desde = d ? new Date(d) : new Date(hoy.getFullYear(), hoy.getMonth(), 1)
    hasta = h ? new Date(h + 'T23:59:59') : new Date()
  }
  return { desde: desde.toISOString(), hasta: hasta.toISOString() }
}

function setRepPeriodo(per) {
  _repPeriodo = per
  document.querySelectorAll('.rep-per-chip').forEach(c => c.classList.toggle('activo', c.dataset.per === per))
  document.getElementById('rep-fechas-custom').style.display = per === 'custom' ? 'flex' : 'none'
  if (per !== 'custom') cargarReporte()
}

function setRepTipo(tipo) {
  _repTipo = tipo
  _repSelId = null; _repSelNombre = 'Todos'
  if (tipo === 'pagos') _pagosVista = 'pendientes'
  document.querySelectorAll('.rep-tab-btn').forEach(c => c.classList.toggle('activo', c.dataset.rep === tipo))
  // El selector individual solo aplica a cliente y vendedor
  const wrap = document.getElementById('rep-selector-wrap')
  wrap.style.display = (tipo === 'cliente' || tipo === 'vendedor') ? 'block' : 'none'
  document.getElementById('rep-selector-label').textContent = 'Todos'
  cargarReporte()
}

async function toggleRepSelector() {
  const dd = document.getElementById('rep-selector-dropdown')
  const visible = dd.style.display !== 'none'
  dd.style.display = visible ? 'none' : 'block'
  if (!visible) {
    // Cargar lista de clientes o vendedores
    const lista = document.getElementById('rep-selector-lista')
    if (_repTipo === 'cliente') {
      const { data } = await db.from('clientes').select('id, razon_social').order('razon_social')
      _repSelectorCache = (data || []).map(c => ({ id: c.id, nombre: c.razon_social }))
    } else {
      const { data } = await db.from('perfiles').select('id, nombre_completo').neq('rol', 'cliente').order('nombre_completo')
      _repSelectorCache = (data || []).map(v => ({ id: v.id, nombre: v.nombre_completo }))
    }
    renderRepSelectorLista(_repSelectorCache)
  }
}

function renderRepSelectorLista(items) {
  const lista = document.getElementById('rep-selector-lista')
  const tipoLabel = _repTipo === 'cliente' ? 'los clientes' : 'los vendedores'
  lista.innerHTML = `<div onclick="seleccionarRep(null,'Todos')" class="cob-dropdown-item">Todos ${tipoLabel}</div>` +
    items.map(i => `<div onclick="seleccionarRep('${i.id}','${i.nombre.replace(/'/g,"\\'")}')" class="cob-dropdown-item">${i.nombre}</div>`).join('')
}

function filtrarRepSelector() {
  const q = document.getElementById('rep-selector-buscar').value.toLowerCase()
  renderRepSelectorLista(_repSelectorCache.filter(i => i.nombre.toLowerCase().includes(q)))
}

function seleccionarRep(id, nombre) {
  _repSelId = id
  _repSelNombre = nombre
  document.getElementById('rep-selector-label').textContent = nombre
  document.getElementById('rep-selector-dropdown').style.display = 'none'
  cargarReporte()
}

async function cargarReporte() {
  const el = document.getElementById(_repTarget)
  el.innerHTML = '<p style="color:var(--color-text-tertiary);font-size:13px;padding:20px;text-align:center">Generando reporte...</p>'
  const { desde, hasta } = getRepRango()

  try {
    if (_repTipo === 'cliente')   await reporteCliente(desde, hasta)
    else if (_repTipo === 'vendedor')  await reporteVendedor(desde, hasta)
    else if (_repTipo === 'productos') await reporteProductos(desde, hasta)
    else if (_repTipo === 'cobranzas') await reporteCobranzas(desde, hasta)
    else if (_repTipo === 'pagos')     await reportePagos(desde, hasta)
    else if (_repTipo === 'evolucion') await reporteEvolucion(desde, hasta)
    else if (_repTipo === 'deuda')     await reporteDeudaAntiguedad(desde, hasta)
    else if (_repTipo === 'inactivos') await reporteClientesInactivos(desde, hasta)
    else if (_repTipo === 'estados')   await reportePedidosPorEstado(desde, hasta)
  } catch (e) {
    console.error('Error en reporte:', e)
    el.innerHTML = '<p style="color:#e24b4a;font-size:13px;padding:20px;text-align:center">Error al generar el reporte</p>'
  }
}

// ── REPORTE CLIENTE ──
// Aplica filtro de vendedor a una query de reporte si el usuario es vendedor
async function aplicarFiltroVendedorReporte(query) {
  const rol = await cargarRolUsuario()
  if (rol === 'vendedor') return query.eq('vendedor_id', usuarioActual.id)
  return query
}

async function reporteCliente(desde, hasta) {
  if (_repSelId) return reporteClienteIndividual(desde, hasta)

  // General: ranking de todos
  let q = db.from('pedidos')
    .select('total, monto_cobrado, estado_cobro, cliente_id, clientes(razon_social)')
    .gte('created_at', desde).lte('created_at', hasta).neq('estado', 'cancelado')
  q = await aplicarFiltroVendedorReporte(q)
  const { data: pedidos } = await q

  const map = {}
  for (const p of (pedidos || [])) {
    const k = p.cliente_id
    if (!k) continue
    if (!map[k]) map[k] = { nombre: p.clientes?.razon_social || '-', facturado:0, cobrado:0, pedidos:0 }
    map[k].facturado += Number(p.total)
    map[k].cobrado   += Number(p.monto_cobrado || 0)
    map[k].pedidos   += 1
  }
  const ranking = Object.values(map).sort((a,b) => b.facturado - a.facturado)
  const totalFact = ranking.reduce((s,r) => s+r.facturado, 0)
  const maxFact = ranking[0]?.facturado || 1

  _repData = ranking.map((r,i) => ({ '#': i+1, Cliente: r.nombre, Pedidos: r.pedidos, Facturado: r.facturado, Cobrado: r.cobrado, 'Pendiente': r.facturado - r.cobrado }))
  _repTitulo = 'Ventas por cliente'

  document.getElementById('rep-contenido').innerHTML = `
    <div class="rep-resumen">
      <div><div class="rep-resumen-l">Total facturado</div><div class="rep-resumen-v">${fmtM(totalFact)}</div></div>
      <div style="text-align:right"><div class="rep-resumen-l">Clientes</div><div class="rep-resumen-v" style="font-size:15px">${ranking.length}</div></div>
    </div>
    ${ranking.length === 0 ? '<p class="vacio">Sin ventas en el período</p>' : ranking.map((r,i) => {
      const pct = r.facturado > 0 ? Math.round((r.cobrado/r.facturado)*100) : 0
      return `
      <div class="rep-fila">
        <div class="rep-rank">${i+1}</div>
        <div class="rep-fila-info">
          <div class="rep-fila-nombre">${r.nombre}</div>
          <div class="rep-fila-detalle">${r.pedidos} pedido${r.pedidos!==1?'s':''} · cobrado ${pct}%</div>
          <div class="rep-fila-bar"><div class="rep-fila-bar-fill" style="width:${Math.round((r.facturado/maxFact)*100)}%"></div></div>
        </div>
        <div class="rep-fila-monto">${fmtM(r.facturado)}</div>
      </div>`
    }).join('')}`
}

async function reporteClienteIndividual(desde, hasta) {
  const { data: pedidos } = await db.from('pedidos')
    .select('id, numero, total, monto_cobrado, estado_cobro, fecha_pedido, created_at')
    .eq('cliente_id', _repSelId).gte('created_at', desde).lte('created_at', hasta)
    .neq('estado', 'cancelado').order('created_at', { ascending: false })

  const facturado = (pedidos||[]).reduce((s,p) => s+Number(p.total), 0)
  const cobrado   = (pedidos||[]).reduce((s,p) => s+Number(p.monto_cobrado||0), 0)
  const debe      = facturado - cobrado

  // Productos que más compra
  const pedidoIds = (pedidos||[]).map(p => p.id)
  let prodMap = {}
  if (pedidoIds.length > 0) {
    const { data: items } = await db.from('pedido_items')
      .select('cantidad, subtotal, productos(descripcion, unidad)')
      .in('pedido_id', pedidoIds)
    for (const it of (items||[])) {
      const k = it.productos?.descripcion || '-'
      if (!prodMap[k]) prodMap[k] = { nombre:k, unidad: it.productos?.unidad||'', cant:0, monto:0 }
      prodMap[k].cant  += Number(it.cantidad)
      prodMap[k].monto += Number(it.subtotal)
    }
  }
  const productos = Object.values(prodMap).sort((a,b) => b.monto - a.monto).slice(0,8)

  _repData = (pedidos||[]).map(p => ({ Pedido:'#'+p.numero, Fecha:formatFecha(p.fecha_pedido||p.created_at), Total:Number(p.total), Cobrado:Number(p.monto_cobrado||0), Estado: p.estado_cobro }))
  _repTitulo = 'Cliente: ' + _repSelNombre

  document.getElementById('rep-contenido').innerHTML = `
    <div class="rep-kpi3">
      <div class="rep-kpi"><div class="rep-kpi-v">${fmtM(facturado)}</div><div class="rep-kpi-l">Facturado</div></div>
      <div class="rep-kpi"><div class="rep-kpi-v" style="color:#1d9e75">${fmtM(cobrado)}</div><div class="rep-kpi-l">Cobrado</div></div>
      <div class="rep-kpi"><div class="rep-kpi-v" style="color:#e24b4a">${fmtM(debe)}</div><div class="rep-kpi-l">Debe</div></div>
    </div>
    <div class="rep-subtitulo">PEDIDOS DEL PERÍODO (${pedidos?.length||0})</div>
    ${(pedidos||[]).length === 0 ? '<p class="vacio">Sin pedidos en el período</p>' : pedidos.map(p => {
      const cobrado = p.estado_cobro === 'cobrado'
      return `<div class="rep-det-fila">
        <div><b>#${p.numero}</b> · ${formatFecha(p.fecha_pedido||p.created_at)}</div>
        <div style="text-align:right"><div style="font-weight:600;color:var(--color-marca-oscuro)">${fmtM(p.total)}</div>
          <span class="${cobrado?'rep-badge-v':'rep-badge-p'}">${cobrado?'Cobrado':'Pendiente'}</span></div>
      </div>`
    }).join('')}
    ${productos.length > 0 ? `
      <div class="rep-subtitulo">PRODUCTOS QUE MÁS COMPRA</div>
      ${productos.map(pr => `<div class="rep-det-fila">
        <div><b>${pr.nombre}</b><div class="rep-det-sub">${pr.cant.toLocaleString('es-AR')} ${pr.unidad}</div></div>
        <div style="font-weight:600;color:var(--color-marca-oscuro)">${fmtM(pr.monto)}</div>
      </div>`).join('')}` : ''}`
}

// ── REPORTE VENDEDOR ──
async function reporteVendedor(desde, hasta) {
  // Seguridad: un vendedor no puede ver el reporte de todo el equipo
  const rolRep = await cargarRolUsuario()
  if (rolRep === 'vendedor') { setRepTipo('cliente'); return }
  if (_repSelId) return reporteVendedorIndividual(desde, hasta)

  const [{ data: pedidos }, { data: cobros }, { data: vendedores }] = await Promise.all([
    db.from('pedidos').select('total, vendedor_id').gte('created_at', desde).lte('created_at', hasta).neq('estado','cancelado'),
    db.from('cobros').select('monto, vendedor_id').gte('created_at', desde).lte('created_at', hasta),
    db.from('perfiles').select('id, nombre_completo').neq('rol','cliente')
  ])

  const ranking = (vendedores||[]).map(v => {
    const peds = (pedidos||[]).filter(p => p.vendedor_id === v.id)
    const cobs = (cobros||[]).filter(c => c.vendedor_id === v.id)
    return {
      nombre: v.nombre_completo,
      pedidos: peds.length,
      facturado: peds.reduce((s,p)=>s+Number(p.total),0),
      cobrado: cobs.reduce((s,c)=>s+Number(c.monto),0)
    }
  }).filter(v => v.pedidos > 0 || v.cobrado > 0).sort((a,b) => b.facturado - a.facturado)

  const totalFact = ranking.reduce((s,r)=>s+r.facturado,0)
  const maxFact = ranking[0]?.facturado || 1
  _repData = ranking.map((r,i) => ({ '#':i+1, Vendedor:r.nombre, Pedidos:r.pedidos, Facturado:r.facturado, Cobrado:r.cobrado }))
  _repTitulo = 'Ventas por vendedor'

  document.getElementById('rep-contenido').innerHTML = `
    <div class="rep-resumen">
      <div><div class="rep-resumen-l">Total facturado</div><div class="rep-resumen-v">${fmtM(totalFact)}</div></div>
      <div style="text-align:right"><div class="rep-resumen-l">Vendedores</div><div class="rep-resumen-v" style="font-size:15px">${ranking.length}</div></div>
    </div>
    ${ranking.length === 0 ? '<p class="vacio">Sin datos en el período</p>' : ranking.map((r,i) => {
      const pct = r.facturado > 0 ? Math.round((r.cobrado/r.facturado)*100) : 0
      return `<div class="rep-fila">
        <div class="rep-rank">${i+1}</div>
        <div class="rep-fila-info">
          <div class="rep-fila-nombre">${r.nombre}</div>
          <div class="rep-fila-detalle">${r.pedidos} pedido${r.pedidos!==1?'s':''} · cobrado ${pct}%</div>
          <div class="rep-fila-bar"><div class="rep-fila-bar-fill" style="width:${Math.round((r.facturado/maxFact)*100)}%"></div></div>
        </div>
        <div class="rep-fila-monto">${fmtM(r.facturado)}</div>
      </div>`
    }).join('')}`
}

async function reporteVendedorIndividual(desde, hasta) {
  const [{ data: pedidos }, { data: cobros }] = await Promise.all([
    db.from('pedidos').select('id, numero, total, monto_cobrado, estado_cobro, fecha_pedido, created_at, clientes(razon_social)')
      .eq('vendedor_id', _repSelId).gte('created_at', desde).lte('created_at', hasta).neq('estado','cancelado').order('created_at',{ascending:false}),
    db.from('cobros').select('monto').eq('vendedor_id', _repSelId).gte('created_at', desde).lte('created_at', hasta)
  ])
  const facturado = (pedidos||[]).reduce((s,p)=>s+Number(p.total),0)
  const cobrado   = (cobros||[]).reduce((s,c)=>s+Number(c.monto),0)

  // Clientes que atendió
  const cliMap = {}
  for (const p of (pedidos||[])) {
    const k = p.clientes?.razon_social || '-'
    if (!cliMap[k]) cliMap[k] = { nombre:k, monto:0, pedidos:0 }
    cliMap[k].monto += Number(p.total); cliMap[k].pedidos += 1
  }
  const clientes = Object.values(cliMap).sort((a,b)=>b.monto-a.monto).slice(0,8)

  _repData = (pedidos||[]).map(p => ({ Pedido:'#'+p.numero, Cliente:p.clientes?.razon_social||'-', Fecha:formatFecha(p.fecha_pedido||p.created_at), Total:Number(p.total) }))
  _repTitulo = 'Vendedor: ' + _repSelNombre

  document.getElementById('rep-contenido').innerHTML = `
    <div class="rep-kpi3">
      <div class="rep-kpi"><div class="rep-kpi-v">${fmtM(facturado)}</div><div class="rep-kpi-l">Facturado</div></div>
      <div class="rep-kpi"><div class="rep-kpi-v" style="color:#1d9e75">${fmtM(cobrado)}</div><div class="rep-kpi-l">Cobrado</div></div>
      <div class="rep-kpi"><div class="rep-kpi-v">${pedidos?.length||0}</div><div class="rep-kpi-l">Pedidos</div></div>
    </div>
    <div class="rep-subtitulo">CLIENTES ATENDIDOS</div>
    ${clientes.length === 0 ? '<p class="vacio">Sin pedidos en el período</p>' : clientes.map(c => `
      <div class="rep-det-fila">
        <div><b>${c.nombre}</b><div class="rep-det-sub">${c.pedidos} pedido${c.pedidos!==1?'s':''}</div></div>
        <div style="font-weight:600;color:var(--color-marca-oscuro)">${fmtM(c.monto)}</div>
      </div>`).join('')}`
}

// ── REPORTE PRODUCTOS ──
async function reporteProductos(desde, hasta) {
  // Traer pedidos del período (no cancelados)
  let qp = db.from('pedidos').select('id').gte('created_at', desde).lte('created_at', hasta).neq('estado','cancelado')
  qp = await aplicarFiltroVendedorReporte(qp)
  const { data: pedidos } = await qp
  const ids = (pedidos||[]).map(p => p.id)
  if (ids.length === 0) {
    document.getElementById('rep-contenido').innerHTML = '<p class="vacio">Sin ventas en el período</p>'
    _repData = []; _repTitulo = 'Productos'
    return
  }
  const { data: items } = await db.from('pedido_items')
    .select('cantidad, subtotal, kg, productos(descripcion, unidad, tipo_precio, unidades_por_caja)').in('pedido_id', ids)

  // Determina cómo nombrar la unidad física de un producto y cuántas trae cada caja
  function unidadFisica(p) {
    const desc = (p?.descripcion || '').toLowerCase()
    const tipo = p?.tipo_precio
    const uxc  = Number(p?.unidades_por_caja) || 1
    // Manteca (Inty / L.C.Ros): vienen en caja. Pilones si son de 2,5kg o 5kg, paquetes el resto
    if (tipo === 'por_kg') {
      const esPilon = /2,5\s*kg|x\s*5\s*kg/i.test(desc)  // "x 2,5 Kg" o "x 5 Kg"
      return { porCaja: uxc, label: esPilon ? 'pilones' : 'paquetes' }
    }
    // Crema en pote por caja (200/350cc): potes
    if (tipo === 'por_unidad_caja') return { porCaja: uxc, label: 'potes' }
    // Sueltos (por_unidad): no van por caja
    if (desc.includes('pote')) return { porCaja: 0, label: 'potes' }
    return { porCaja: 0, label: 'unidades' }
  }

  const map = {}
  for (const it of (items||[])) {
    const p = it.productos
    const k = p?.descripcion || '-'
    if (!map[k]) {
      const uf = unidadFisica(p)
      map[k] = { nombre:k, cajas:0, fisica:0, fisicaLabel:uf.label, porCaja:uf.porCaja, kg:0, monto:0 }
    }
    const cant = Number(it.cantidad) || 0
    const r = map[k]
    if (r.porCaja > 0) { r.cajas += cant; r.fisica += cant * r.porCaja }   // se pidió en cajas
    else { r.fisica += cant }                                              // se pidió suelto (sin cajas)
    r.kg += Number(it.kg) || 0
    r.monto += Number(it.subtotal) || 0
  }

  const ranking = Object.values(map).sort((a,b)=>b.monto-a.monto)
  const totMonto = ranking.reduce((s,r)=>s+r.monto,0)
  const totKg    = ranking.reduce((s,r)=>s+r.kg,0)
  const totCajas = ranking.reduce((s,r)=>s+r.cajas,0)

  _repTitulo = 'Productos'
  _repData = ranking.map(r => ({
    Producto: r.nombre,
    Cajas: r.porCaja > 0 ? r.cajas : '—',
    Cantidad: `${Math.round(r.fisica)} ${r.fisicaLabel}`,
    Kg: Math.round(r.kg*10)/10,
    Facturado: r.monto
  }))
  _repData.push({ Producto:'TOTAL', Cajas: totCajas, Cantidad:'—', Kg: Math.round(totKg*10)/10, Facturado: totMonto })

  document.getElementById('rep-contenido').innerHTML = `
    <div class="rep-resumen">
      <div><div class="rep-resumen-l">Total facturado</div><div class="rep-resumen-v">${fmtM(totMonto)}</div></div>
      <div style="text-align:right"><div class="rep-resumen-l">Total kg</div><div class="rep-resumen-v" style="font-size:15px">${totKg.toLocaleString('es-AR',{maximumFractionDigits:1})} kg</div></div>
    </div>
    ${ranking.length === 0 ? '<p class="vacio">Sin ventas en el período</p>' : `
    <div style="overflow-x:auto">
    <table style="width:100%;border-collapse:collapse;font-size:12px;margin-top:8px">
      <thead>
        <tr style="background:var(--color-marca);color:#fff;text-align:left">
          <th style="padding:9px 10px">Producto</th>
          <th style="padding:9px 10px;text-align:right">Cajas</th>
          <th style="padding:9px 10px;text-align:right">Cantidad</th>
          <th style="padding:9px 10px;text-align:right">Kg</th>
          <th style="padding:9px 10px;text-align:right">Facturado</th>
        </tr>
      </thead>
      <tbody>
        ${ranking.map((r,i) => `
          <tr style="border-bottom:0.5px solid var(--color-border-tertiary);${i%2?'background:var(--color-background-tertiary)':''}">
            <td style="padding:9px 10px">${r.nombre}</td>
            <td style="padding:9px 10px;text-align:right">${r.porCaja > 0 ? r.cajas.toLocaleString('es-AR') : '—'}</td>
            <td style="padding:9px 10px;text-align:right">${Math.round(r.fisica).toLocaleString('es-AR')} ${r.fisicaLabel}</td>
            <td style="padding:9px 10px;text-align:right">${r.kg.toLocaleString('es-AR',{maximumFractionDigits:1})}</td>
            <td style="padding:9px 10px;text-align:right;font-weight:600">${fmtM(r.monto)}</td>
          </tr>`).join('')}
        <tr style="background:var(--color-marca-oscuro);color:#fff;font-weight:600">
          <td style="padding:10px">TOTAL</td>
          <td style="padding:10px;text-align:right">${totCajas.toLocaleString('es-AR')}</td>
          <td style="padding:10px;text-align:right">—</td>
          <td style="padding:10px;text-align:right">${totKg.toLocaleString('es-AR',{maximumFractionDigits:1})}</td>
          <td style="padding:10px;text-align:right">${fmtM(totMonto)}</td>
        </tr>
      </tbody>
    </table>
    </div>`}`
}

// ── REPORTE COBRANZAS ──
async function reporteCobranzas(desde, hasta) {
  let qc = db.from('cobros').select('monto, medio_pago, created_at, vendedor_id').gte('created_at', desde).lte('created_at', hasta)
  qc = await aplicarFiltroVendedorReporte(qc)
  const { data: cobros } = await qc
  const total = (cobros||[]).reduce((s,c)=>s+Number(c.monto),0)

  // Por medio de pago
  const medios = {}
  for (const c of (cobros||[])) medios[c.medio_pago] = (medios[c.medio_pago]||0) + Number(c.monto)
  const maxMedio = Math.max(...Object.values(medios), 1)
  const iconos = { efectivo:'<i class="ti ti-cash" aria-hidden="true"></i>', transferencia:'<i class="ti ti-building-bank" aria-hidden="true"></i>', cheque:'<i class="ti ti-receipt" aria-hidden="true"></i>', echeq:'<i class="ti ti-device-mobile" aria-hidden="true"></i>' }

  _repData = Object.entries(medios).map(([m,v]) => ({ 'Medio de pago': labelMedio(m), Monto: v }))
  _repData.push({ 'Medio de pago':'TOTAL', Monto: total })
  _repTitulo = 'Cobranzas por período'

  document.getElementById(_repTarget).innerHTML = `
    <div class="rep-resumen">
      <div><div class="rep-resumen-l">Total cobrado</div><div class="rep-resumen-v">${fmtM(total)}</div></div>
      <div style="text-align:right"><div class="rep-resumen-l">Cobros</div><div class="rep-resumen-v" style="font-size:15px">${cobros?.length||0}</div></div>
    </div>
    <div class="rep-subtitulo">POR MEDIO DE PAGO</div>
    ${Object.keys(medios).length === 0 ? '<p class="vacio">Sin cobros en el período</p>' :
      Object.entries(medios).sort((a,b)=>b[1]-a[1]).map(([m,v]) => `
      <div class="rep-fila">
        <div class="rep-fila-info">
          <div class="rep-fila-nombre">${iconos[m]||'•'} ${labelMedio(m)}</div>
          <div class="rep-fila-bar"><div class="rep-fila-bar-fill" style="width:${Math.round((v/maxMedio)*100)}%"></div></div>
        </div>
        <div class="rep-fila-monto">${fmtM(v)}</div>
      </div>`).join('')}`
}

// ── REPORTE DE PAGOS (con confirmación de la empresa) ──
function setPagosVista(v) {
  _pagosVista = v
  cargarReporte()
}

async function confirmarIngresoPago(cobroId) {
  if (!await confirmar('¿Marcar este pago como rendido a la empresa? Pasa a "Rendidos" y no vuelve a aparecer en "Por rendir".', 'Marcar rendido')) return
  const { error } = await db.from('cobros').update({
    confirmado_empresa: true,
    fecha_confirmado: new Date().toISOString(),
    confirmado_por: usuarioActual?.id || null
  }).eq('id', cobroId)
  if (error) { avisar('No se pudo confirmar el pago'); return }
  await cargarReporte()
}

async function togglePagoDetalle(cobroId, pedidoId, fotoUrl) {
  const cont = document.getElementById('pago-det-' + cobroId)
  if (!cont) return
  if (cont.dataset.open === '1') { cont.innerHTML = ''; cont.dataset.open = '0'; return }
  cont.dataset.open = '1'
  cont.innerHTML = '<p style="font-size:12px;color:var(--color-text-tertiary);padding:8px 2px">Cargando comprobantes...</p>'

  const { data: docs } = await db.from('documentos_pedido')
    .select('tipo, archivo_url, nota').eq('pedido_id', pedidoId).order('created_at')

  const miniatura = (url, label) => {
    const esImg = /\.(jpg|jpeg|png|gif|webp)(\?|$)/i.test(url)
    return `<div style="display:flex;flex-direction:column;align-items:center;gap:4px;width:84px">
      ${esImg
        ? `<img src="${url}" onclick="abrirFotoProblema('${url}')" style="width:84px;height:84px;object-fit:cover;border-radius:10px;cursor:zoom-in;border:1px solid var(--color-border-secondary)">`
        : `<div onclick="abrirFotoProblema('${url}')" style="width:84px;height:84px;border-radius:10px;cursor:pointer;border:1px solid var(--color-border-secondary);display:flex;align-items:center;justify-content:center;background:var(--color-fondo-secundario)"><i class="ti ti-file-text" style="font-size:28px;color:var(--color-marca)"></i></div>`}
      <span style="font-size:11px;color:var(--color-text-tertiary);text-align:center;line-height:1.2">${label}</span>
    </div>`
  }

  const comprobantePago = fotoUrl ? miniatura(fotoUrl, 'Comprobante del pago') : ''
  const docsPedido = (docs || []).map(d => miniatura(d.archivo_url, labelTipoDoc(d.tipo) + (d.nota ? ' · ' + d.nota : ''))).join('')
  const hayAlgo = comprobantePago || docsPedido

  cont.innerHTML = `
    <div style="background:var(--color-fondo-secundario);border-radius:10px;padding:12px;margin:4px 0 10px">
      ${!hayAlgo ? '<p style="font-size:12px;color:var(--color-text-tertiary);margin:0">Este pago no tiene comprobantes ni documentos cargados.</p>' : `
        ${comprobantePago ? `<div style="font-size:11px;font-weight:600;color:var(--color-text-secondary);margin-bottom:6px;letter-spacing:.5px">PAGO</div><div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:${docsPedido?'12px':'0'}">${comprobantePago}</div>` : ''}
        ${docsPedido ? `<div style="font-size:11px;font-weight:600;color:var(--color-text-secondary);margin-bottom:6px;letter-spacing:.5px">FACTURA / REMITO DEL PEDIDO</div><div style="display:flex;gap:10px;flex-wrap:wrap">${docsPedido}</div>` : ''}
      `}
    </div>`
}

async function reportePagos(desde, hasta) {
  const puedeConfirmar = rolUsuarioActual === 'admin' || rolUsuarioActual === 'empresa'
  const verConfirmados = _pagosVista === 'confirmados'

  let q = db.from('cobros')
    .select('id, pedido_id, monto, medio_pago, fecha_cobro, created_at, confirmado_empresa, fecha_confirmado, foto_url, vendedor_id, pedidos(numero, clientes(razon_social))')
    .eq('confirmado_empresa', verConfirmados)
    .order('fecha_cobro', { ascending: false })
  // Pendientes: se muestran TODOS (sin importar el período). Confirmados: del período elegido.
  if (verConfirmados) q = q.gte('created_at', desde).lte('created_at', hasta)
  q = await aplicarFiltroVendedorReporte(q)
  const { data: cobros } = await q

  const lista = cobros || []
  const total = lista.reduce((s,c)=>s+Number(c.monto||0),0)
  const iconos = { efectivo:'<i class="ti ti-cash" aria-hidden="true"></i>', transferencia:'<i class="ti ti-building-bank" aria-hidden="true"></i>', cheque:'<i class="ti ti-receipt" aria-hidden="true"></i>', echeq:'<i class="ti ti-device-mobile" aria-hidden="true"></i>' }

  _repData = lista.map(c => ({
    Fecha: formatFecha(c.fecha_cobro || c.created_at),
    Pedido: '#' + (c.pedidos?.numero ?? '-'),
    Cliente: c.pedidos?.clientes?.razon_social || '-',
    Medio: labelMedio(c.medio_pago),
    Monto: Number(c.monto||0),
    Estado: verConfirmados ? 'Rendido' : 'No rendido'
  }))
  _repTitulo = verConfirmados ? 'Pagos rendidos' : 'Pagos cobrados por rendir'

  const chip = (v, txt) => `<button onclick="setPagosVista('${v}')" style="flex:1;padding:8px;border-radius:8px;border:1px solid ${_pagosVista===v?'var(--color-marca)':'var(--color-border-secondary)'};background:${_pagosVista===v?'var(--color-marca)':'#fff'};color:${_pagosVista===v?'#fff':'var(--color-text-secondary)'};font-size:13px;font-weight:600;cursor:pointer">${txt}</button>`

  const filas = lista.map(c => `
    <div style="border-bottom:1px solid var(--color-border-tertiary)">
      <div class="rep-fila" style="align-items:center;border-bottom:none;cursor:pointer" onclick="togglePagoDetalle('${c.id}','${c.pedido_id}','${c.foto_url||''}')">
        <div class="rep-fila-info">
          <div class="rep-fila-nombre">${iconos[c.medio_pago]||'•'} ${c.pedidos?.clientes?.razon_social || '-'} <span style="color:var(--color-text-tertiary);font-weight:400">· Pedido #${c.pedidos?.numero ?? '-'}</span></div>
          <div style="font-size:12px;color:var(--color-text-tertiary);margin-top:2px">${formatFecha(c.fecha_cobro || c.created_at)} · ${labelMedio(c.medio_pago)} · ${verConfirmados ? ('<i class="ti ti-circle-check" aria-hidden="true" style="color:#1d9e75"></i> rendido' + (c.fecha_confirmado ? ' ' + formatFecha(c.fecha_confirmado) : '')) : '<i class="ti ti-alert-circle" aria-hidden="true" style="color:#d68910"></i> cobrado · falta rendir'} · <span style="color:var(--color-marca)"><i class="ti ti-photo" aria-hidden="true"></i> ver comprobantes</span></div>
        </div>
        <div style="text-align:right;display:flex;flex-direction:column;align-items:flex-end;gap:4px">
          <div class="rep-fila-monto">${fmtM(Number(c.monto||0))}</div>
          ${!verConfirmados && puedeConfirmar ? `<button onclick="event.stopPropagation();confirmarIngresoPago('${c.id}')" style="background:#1d9e75;color:#fff;border:none;border-radius:8px;padding:5px 10px;font-size:12px;font-weight:600;cursor:pointer"><i class="ti ti-check" aria-hidden="true"></i> Marcar rendido</button>` : ''}
        </div>
      </div>
      <div id="pago-det-${c.id}" data-open="0" style="padding:0 2px"></div>
    </div>`).join('')

  document.getElementById(_repTarget).innerHTML = `
    <div style="display:flex;gap:8px;margin-bottom:12px">
      ${chip('pendientes','Por rendir')}
      ${chip('confirmados','Rendidos')}
    </div>
    <div class="rep-resumen">
      <div><div class="rep-resumen-l">${verConfirmados?'Total rendido':'Total por rendir'}</div><div class="rep-resumen-v">${fmtM(total)}</div></div>
      <div style="text-align:right"><div class="rep-resumen-l">Pagos</div><div class="rep-resumen-v" style="font-size:15px">${lista.length}</div></div>
    </div>
    <div class="rep-subtitulo">${verConfirmados ? 'RENDIDOS EN EL PERÍODO' : 'COBRADO · FALTA RENDIR (TODOS)'}</div>
    ${lista.length === 0 ? `<p class="vacio">${verConfirmados ? 'Sin pagos rendidos en el período' : '¡Todo rendido! No hay pagos por rendir'}</p>` : filas}`
}

// ── REPORTE PEDIDOS POR ESTADO ──
async function reportePedidosPorEstado(desde, hasta) {
  let q = db.from('pedidos').select('etapa, total, vendedor_id').gte('created_at', desde).lte('created_at', hasta).neq('estado','cancelado')
  q = await aplicarFiltroVendedorReporte(q)
  const { data: pedidos } = await q

  const etapaLabel = { pendiente_aprobacion:'Pendiente de aprobación', confirmado:'Confirmado', facturado:'Facturado', enviado:'En camino', recibido:'Entregado', cobrado:'Cobrado' }
  const orden = ['pendiente_aprobacion','confirmado','facturado','enviado','recibido','cobrado']

  const grupos = {}
  for (const p of (pedidos||[])) {
    const e = p.etapa || 'confirmado'
    if (!grupos[e]) grupos[e] = { cant:0, monto:0 }
    grupos[e].cant++; grupos[e].monto += Number(p.total)||0
  }
  const totalPed = (pedidos||[]).length
  const maxCant = Math.max(...Object.values(grupos).map(g=>g.cant), 1)

  _repData = orden.filter(e=>grupos[e]).map(e => ({ Estado: etapaLabel[e]||e, Pedidos: grupos[e].cant, Monto: grupos[e].monto }))
  _repTitulo = 'Pedidos por estado'

  document.getElementById('rep-contenido').innerHTML = `
    <div class="rep-resumen">
      <div><div class="rep-resumen-l">Total de pedidos</div><div class="rep-resumen-v" style="font-size:18px">${totalPed}</div></div>
    </div>
    ${totalPed === 0 ? '<p class="vacio">Sin pedidos en el período</p>' :
      orden.filter(e=>grupos[e]).map(e => `
      <div class="rep-fila">
        <div class="rep-fila-info">
          <div class="rep-fila-nombre">${etapaLabel[e]||e}</div>
          <div class="rep-fila-bar"><div class="rep-fila-bar-fill" style="width:${Math.round((grupos[e].cant/maxCant)*100)}%"></div></div>
        </div>
        <div class="rep-fila-monto">${grupos[e].cant} · ${fmtM(grupos[e].monto)}</div>
      </div>`).join('')}`
}

// ── REPORTE EVOLUCIÓN MENSUAL ──
async function reporteEvolucion(desde, hasta) {
  const meses = []
  const hoy = new Date()
  for (let i=5; i>=0; i--) {
    const d = new Date(hoy.getFullYear(), hoy.getMonth()-i, 1)
    meses.push({ y:d.getFullYear(), m:d.getMonth(), label:d.toLocaleDateString('es-AR',{month:'short',year:'2-digit'}), monto:0 })
  }
  const desde6 = new Date(hoy.getFullYear(), hoy.getMonth()-5, 1).toISOString()

  let q = db.from('pedidos').select('total, created_at, vendedor_id').gte('created_at', desde6).neq('estado','cancelado')
  q = await aplicarFiltroVendedorReporte(q)
  const { data: pedidos } = await q

  for (const p of (pedidos||[])) {
    const d = new Date(p.created_at)
    const mes = meses.find(x => x.y===d.getFullYear() && x.m===d.getMonth())
    if (mes) mes.monto += Number(p.total)||0
  }
  const maxMonto = Math.max(...meses.map(m=>m.monto), 1)

  _repData = meses.map(m => ({ Mes: m.label, Facturado: m.monto }))
  _repTitulo = 'Evolución mensual (últimos 6 meses)'

  document.getElementById('rep-contenido').innerHTML = `
    <div class="rep-subtitulo">FACTURACIÓN — ÚLTIMOS 6 MESES</div>
    <div style="display:flex;align-items:flex-end;gap:8px;height:180px;padding:10px 0 0">
      ${meses.map(m => `
        <div style="flex:1;display:flex;flex-direction:column;align-items:center;height:100%;justify-content:flex-end">
          <div style="font-size:10px;color:var(--color-text-tertiary);margin-bottom:4px">${m.monto>0?'$'+Math.round(m.monto/1000)+'k':''}</div>
          <div style="width:100%;background:#0d8fd1;border-radius:6px 6px 0 0;height:${Math.round((m.monto/maxMonto)*100)}%;min-height:${m.monto>0?'4px':'0'}"></div>
          <div style="font-size:11px;color:var(--color-text-secondary);margin-top:6px;text-transform:capitalize">${m.label}</div>
        </div>`).join('')}
    </div>`
}

// ── REPORTE DEUDA POR ANTIGÜEDAD ──
async function reporteDeudaAntiguedad(desde, hasta) {
  let q = db.from('pedidos').select('total, monto_cobrado, fecha_vencimiento_cobro, created_at, cliente_id, vendedor_id, clientes(razon_social)')
    .or('estado_cobro.is.null,estado_cobro.eq.pendiente,estado_cobro.eq.parcial').neq('etapa','cancelado')
  q = await aplicarFiltroVendedorReporte(q)
  const { data: pedidos } = await q

  const hoy = new Date()
  const tramos = { '0-30':0, '31-60':0, '61-90':0, '90+':0 }
  let totalDeuda = 0
  for (const p of (pedidos||[])) {
    const saldo = Number(p.total) - Number(p.monto_cobrado||0)
    if (saldo <= 0) continue
    totalDeuda += saldo
    const ref = p.fecha_vencimiento_cobro ? new Date(p.fecha_vencimiento_cobro) : new Date(p.created_at)
    const dias = Math.floor((hoy - ref) / (1000*60*60*24))
    if (dias <= 30) tramos['0-30'] += saldo
    else if (dias <= 60) tramos['31-60'] += saldo
    else if (dias <= 90) tramos['61-90'] += saldo
    else tramos['90+'] += saldo
  }
  const maxTramo = Math.max(...Object.values(tramos), 1)
  const tramoLabel = { '0-30':'Al día / hasta 30 días', '31-60':'31 a 60 días', '61-90':'61 a 90 días', '90+':'Más de 90 días' }
  const tramoColor = { '0-30':'#1d9e75', '31-60':'#d68910', '61-90':'#e07b39', '90+':'#e24b4a' }

  _repData = Object.entries(tramos).map(([t,v]) => ({ Antigüedad: tramoLabel[t], Deuda: v }))
  _repData.push({ Antigüedad:'TOTAL', Deuda: totalDeuda })
  _repTitulo = 'Deuda por antigüedad'

  document.getElementById(_repTarget).innerHTML = `
    <div class="rep-resumen">
      <div><div class="rep-resumen-l">Deuda total pendiente</div><div class="rep-resumen-v" style="color:#e24b4a">${fmtM(totalDeuda)}</div></div>
    </div>
    ${totalDeuda === 0 ? '<p class="vacio">No hay deuda pendiente</p>' :
      Object.entries(tramos).map(([t,v]) => `
      <div class="rep-fila">
        <div class="rep-fila-info">
          <div class="rep-fila-nombre">${tramoLabel[t]}</div>
          <div class="rep-fila-bar"><div class="rep-fila-bar-fill" style="width:${Math.round((v/maxTramo)*100)}%;background:${tramoColor[t]}"></div></div>
        </div>
        <div class="rep-fila-monto">${fmtM(v)}</div>
      </div>`).join('')}`
}

// ── REPORTE CLIENTES INACTIVOS ──
async function reporteClientesInactivos(desde, hasta) {
  const hoy = new Date()
  const corte = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()-60).toISOString()

  let qc = db.from('clientes').select('id, razon_social, telefono, vendedor_id').eq('activo', true)
  if (await cargarRolUsuario() === 'vendedor') qc = qc.eq('vendedor_id', usuarioActual.id)
  const { data: clientes } = await qc

  let qp = db.from('pedidos').select('cliente_id, created_at').neq('estado','cancelado').order('created_at',{ascending:false})
  qp = await aplicarFiltroVendedorReporte(qp)
  const { data: pedidos } = await qp

  const ultimoPedido = {}
  for (const p of (pedidos||[])) {
    if (!ultimoPedido[p.cliente_id]) ultimoPedido[p.cliente_id] = p.created_at
  }

  const inactivos = (clientes||[]).map(c => ({
    nombre: c.razon_social,
    telefono: c.telefono,
    ultimo: ultimoPedido[c.id] || null
  })).filter(c => !c.ultimo || c.ultimo < corte)
    .sort((a,b) => (a.ultimo||'') < (b.ultimo||'') ? -1 : 1)

  _repData = inactivos.map(c => ({ Cliente: c.nombre, 'Último pedido': c.ultimo ? formatFecha(c.ultimo) : 'Nunca' }))
  _repTitulo = 'Clientes inactivos (+60 días sin comprar)'

  document.getElementById('rep-contenido').innerHTML = `
    <div class="rep-resumen">
      <div><div class="rep-resumen-l">Clientes inactivos</div><div class="rep-resumen-v" style="font-size:18px">${inactivos.length}</div></div>
    </div>
    ${inactivos.length === 0 ? '<p class="vacio">Todos tus clientes compraron recientemente</p>' :
      inactivos.map(c => `
      <div class="rep-fila">
        <div class="rep-fila-info">
          <div class="rep-fila-nombre">${c.nombre}</div>
          <div style="font-size:11px;color:var(--color-text-tertiary)">${c.telefono || 'Sin teléfono'}</div>
        </div>
        <div class="rep-fila-monto" style="font-size:12px;color:var(--color-text-secondary)">${c.ultimo ? 'Últ: '+formatFecha(c.ultimo) : 'Nunca compró'}</div>
      </div>`).join('')}`
}

// ── EXPORTAR ──
function exportarReporteExcel() {
  if (!_repData || _repData.length === 0) { avisar('No hay datos para exportar'); return }
  const cols = Object.keys(_repData[0])
  const sep = ';'  // Excel en español usa ; como separador de columnas
  const celda = (v) => {
    if (typeof v === 'number') return String(v).replace('.', ',')  // decimal con coma (formato es-AR)
    let s = String(v ?? '')
    if (s.includes(sep) || s.includes('"') || s.includes('\n')) s = '"' + s.replace(/"/g,'""') + '"'
    return s
  }
  let csv = cols.join(sep) + '\n'
  for (const row of _repData) {
    csv += cols.map(c => celda(row[c])).join(sep) + '\n'
  }
  const blob = new Blob(['\ufeff' + csv], { type:'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${_repTitulo.replace(/[:\s]/g,'_')}_${new Date().toISOString().split('T')[0]}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

function exportarReportePDF() {
  if (!_repData || _repData.length === 0) { avisar('No hay datos para exportar'); return }
  const cols = Object.keys(_repData[0])
  const w = window.open('', '_blank')
  // Columnas que son montos de dinero (llevan $). El resto (#, Pedidos, Fecha, etc.) va tal cual.
  const colMonto = ['Facturado', 'Cobrado', 'Pendiente', 'Total']
  const fmt = (v, col) => (colMonto.includes(col) && typeof v === 'number') ? '$' + v.toLocaleString('es-AR') : v
  w.document.write(`
    <html><head><title>${_repTitulo}</title>
    <style>
      body{font-family:Arial,sans-serif;padding:30px;color:#1a1a1a}
      h1{color:#0d8fd1;font-size:20px;margin-bottom:4px}
      .sub{color:#888;font-size:13px;margin-bottom:20px}
      table{width:100%;border-collapse:collapse;font-size:13px}
      th{background:#0d8fd1;color:white;text-align:left;padding:8px 10px}
      td{padding:8px 10px;border-bottom:0.5px solid #e0e0e0}
      tr:nth-child(even){background:#f4f6f8}
    </style></head><body>
    <h1>🥛 La Cabaña — ${_repTitulo}</h1>
    <div class="sub">Cooperativa de Trabajo · Generado el ${new Date().toLocaleDateString('es-AR')}</div>
    <table>
      <thead><tr>${cols.map(c => `<th>${c}</th>`).join('')}</tr></thead>
      <tbody>${_repData.map(r => `<tr>${cols.map(c => `<td>${fmt(r[c], c)}</td>`).join('')}</tr>`).join('')}</tbody>
    </table>
    </body></html>`)
  w.document.close()
  setTimeout(() => w.print(), 400)
}

// Cerrar dropdown selector al tocar afuera
document.addEventListener('click', (e) => {
  const wrap = document.getElementById('rep-selector-wrap')
  const dd = document.getElementById('rep-selector-dropdown')
  if (wrap && dd && dd.style.display !== 'none' && !wrap.contains(e.target)) {
    dd.style.display = 'none'
  }
})


// ================================================
// INFORMAR PAGO (Cliente)
// ================================================
let _informarPagoPedidoId = null

function abrirInformarPago(pedidoId, clienteNombre, pendiente) {
  _informarPagoPedidoId = pedidoId
  const modal = document.getElementById('modal-informar-pago')
  document.getElementById('ip-pedido-nombre').textContent = clienteNombre
  document.getElementById('ip-monto').value = pendiente || ''
  document.getElementById('ip-medio').value = 'transferencia'
  document.getElementById('ip-archivo').value = ''
  document.getElementById('ip-orden').value = ''
  toggleOrdenPago()
  modal.style.display = 'flex'
}

function cerrarInformarPago() {
  document.getElementById('modal-informar-pago').style.display = 'none'
  _informarPagoPedidoId = null
}

function toggleOrdenPago() {
  // La orden de pago aplica para transferencia/cheque/echeq, no para efectivo
  const medio = document.getElementById('ip-medio').value
  const wrap = document.getElementById('ip-orden-wrap')
  if (wrap) wrap.style.display = (medio === 'efectivo') ? 'none' : 'block'
}

async function confirmarInformarPago() {
  if (!_informarPagoPedidoId) return
  const monto  = Number(document.getElementById('ip-monto').value)
  const medio  = document.getElementById('ip-medio').value
  const orden  = document.getElementById('ip-orden').value
  const archivoFile = document.getElementById('ip-archivo').files[0]

  if (!monto || monto <= 0) { avisar('Ingresá el monto del pago'); return }

  const btn = document.getElementById('ip-btn-confirmar')
  if (btn) { btn.disabled = true; btn.textContent = 'Enviando...' }

  // Subir comprobante si hay
  let comprobanteUrl = null
  if (archivoFile) {
    const ext = archivoFile.name.split('.').pop()
    const path = `pago_${_informarPagoPedidoId}_${Date.now()}.${ext}`
    const { error: upErr } = await db.storage.from('comprobantes').upload(path, archivoFile, { upsert: true })
    if (!upErr) {
      const { data: ud } = db.storage.from('comprobantes').getPublicUrl(path)
      comprobanteUrl = ud.publicUrl
    }
  }

  // Registrar el pago informado como PENDIENTE DE VERIFICAR (no descuenta deuda)
  const { data: pago, error } = await db.from('pagos_informados').insert({
    pedido_id:      _informarPagoPedidoId,
    cliente_id:     clienteIdUsuario,
    monto,
    medio_pago:     medio,
    orden_pago:     orden || null,
    comprobante_url: comprobanteUrl,
    estado:         'pendiente_verificar',
    informado_por:  usuarioActual.id
  }).select().single()

  if (error) {
    // Si la tabla no existe o falla, avisar claramente
    if (btn) { btn.disabled = false; btn.textContent = '✅ Informar pago' }
    avisar('Error al informar el pago: ' + error.message + '\n\nVerificá que la tabla "pagos_informados" exista en la base.')
    return
  }

  // Registrar en historial del pedido
  await registrarHistorial(_informarPagoPedidoId, 'pago_informado',
    `Pago informado por el cliente — ${labelMedio(medio)} $${monto.toLocaleString('es-AR')}${comprobanteUrl ? ' | comprobante: ' + comprobanteUrl : ''}`)

  // Notificar a empresa/vendedor para verificar
  const { data: p } = await db.from('pedidos').select('numero, vendedor_id, clientes(razon_social)').eq('id', _informarPagoPedidoId).single()
  await db.from('notificaciones_admin').insert({
    tipo: 'pago_informado',
    titulo: 'Pago informado para verificar',
    mensaje: `${p?.clientes?.razon_social || 'Un cliente'} informó un pago de $${monto.toLocaleString('es-AR')} (${labelMedio(medio)}) en el pedido #${p?.numero} — verificar`,
    pedido_id: _informarPagoPedidoId,
    leida: false
  })

  if (btn) { btn.disabled = false; btn.textContent = '✅ Informar pago' }
  cerrarInformarPago()
  avisar('✅ Pago informado. La empresa lo va a verificar pronto.')
  cargarCobranza()
}

// Verificar un pago informado (empresa/vendedor) — descuenta la deuda
async function verificarPagoInformado(pagoId) {
  const { data: pago } = await db.from('pagos_informados').select('*').eq('id', pagoId).single()
  if (!pago) return
  if (!await confirmar(`¿Verificar el pago de $${Number(pago.monto).toLocaleString('es-AR')}? Se registrará como cobrado.`, 'Verificar')) return

  // Registrar el cobro real (la columna del comprobante en `cobros` se llama foto_url)
  const estadoMapPago = { efectivo:'cobrado_efectivo', transferencia:'cobrado_transferencia', cheque:'cobrado_cheque', echeq:'cobrado_cheque' }
  const { error: errCobro } = await db.from('cobros').insert({
    pedido_id:   pago.pedido_id,
    monto:       pago.monto,
    medio_pago:  pago.medio_pago,
    estado:      estadoMapPago[pago.medio_pago] || 'cobrado_efectivo',
    vendedor_id: usuarioActual.id,
    foto_url:    pago.comprobante_url || null
  })
  if (errCobro) { avisar('No se pudo registrar el cobro: ' + errCobro.message); return }

  // Actualizar el pedido (sumar a monto_cobrado)
  const { data: ped } = await db.from('pedidos').select('total, monto_cobrado').eq('id', pago.pedido_id).single()
  const nuevoCobrado = Number(ped?.monto_cobrado || 0) + Number(pago.monto)
  const estadoCobro = nuevoCobrado >= Number(ped?.total || 0) ? 'cobrado' : 'parcial'
  const { error: errPed } = await db.from('pedidos').update({ monto_cobrado: nuevoCobrado, estado_cobro: estadoCobro }).eq('id', pago.pedido_id)
  if (errPed) { avisar('El cobro se registró pero no se pudo actualizar el pedido: ' + errPed.message) }

  // Marcar el pago como verificado
  await db.from('pagos_informados').update({ estado: 'verificado', verificado_por: usuarioActual.id }).eq('id', pagoId)

  // Notificar al cliente
  if (pago.cliente_id) {
    const { data: p } = await db.from('pedidos').select('numero').eq('id', pago.pedido_id).single()
    await db.from('notificaciones').insert({
      cliente_id: pago.cliente_id,
      tipo: 'pago_verificado',
      titulo: 'Pago verificado ✅',
      mensaje: `Tu pago del pedido #${p?.numero} fue verificado. ¡Gracias!`,
      leida: false
    })
  }

  avisar('✅ Pago verificado y registrado.')
  cargarCobranza()
}


// ════════════════════════════════════════════════
// CARGAR RECLAMO — flujo de 3 pasos (tipo → motivo → pedido + detalle)
// ════════════════════════════════════════════════
let _reclamoPedidoId = null
let _reclamoTipo = null
let _reclamoMotivo = null

// Motivos por tipo de reclamo
const MOTIVOS_RECLAMO = {
  problema_recepcion: [
    'Faltante (llegó de menos)',
    'Vino otra cosa (error de pedido)',
    'Producto dañado al llegar'
  ],
  problema_producto: [
    'Producto en mal estado / vencido',
    'Producto defectuoso',
    'Otro problema del producto'
  ],
  problema_cobranza: [
    'Factura mal hecha',
    'Monto incorrecto',
    'Pago mal registrado',
    'Comprobante ilegible',
    'Documento mal cargado',
    'Pedido de postergar pago'
  ]
}

function abrirModalReclamo() {
  const modal = document.getElementById('modal-reclamo')
  if (!modal) { avisar('Actualizá la página (Ctrl+Shift+R) para cargar la última versión.'); return }
  _reclamoPedidoId = null
  _reclamoTipo = null
  _reclamoMotivo = null
  const descEl = document.getElementById('reclamo-desc')
  const fotoEl = document.getElementById('reclamo-foto')
  if (descEl) descEl.value = ''
  if (fotoEl) fotoEl.value = ''
  _reclamoMostrarPaso(1)
  modal.style.display = 'flex'
}

function cerrarModalReclamo() {
  const m = document.getElementById('modal-reclamo')
  if (m) m.style.display = 'none'
  _reclamoPedidoId = null
  _reclamoTipo = null
  _reclamoMotivo = null
}

function _reclamoMostrarPaso(n) {
  for (let i = 1; i <= 3; i++) {
    const step = document.getElementById('reclamo-step-' + i)
    if (step) step.style.display = (i === n) ? 'block' : 'none'
  }
  // Resaltar paso actual en la barra
  document.querySelectorAll('.rec-paso').forEach(el => {
    const p = parseInt(el.getAttribute('data-paso'))
    el.style.fontWeight = (p === n) ? '600' : '400'
    el.style.color = (p === n) ? 'var(--color-marca)' : 'var(--color-text-tertiary)'
  })
}

// Paso 1 → elegir tipo
function reclamoElegirTipo(tipo) {
  _reclamoTipo = tipo
  // Renderizar motivos
  const cont = document.getElementById('reclamo-motivos')
  const motivos = MOTIVOS_RECLAMO[tipo] || []
  cont.innerHTML = motivos.map(m => `
    <button onclick="reclamoElegirMotivo('${m.replace(/'/g,"\\'")}')"
      style="text-align:left;border:0.5px solid var(--color-border-tertiary);background:#fff;border-radius:8px;padding:11px 13px;font-size:13px;cursor:pointer">
      ${m}
    </button>`).join('')
  _reclamoMostrarPaso(2)
}

function reclamoVolverPaso(n) {
  _reclamoMostrarPaso(n)
}

// Paso 2 → elegir motivo, cargar pedidos
async function reclamoElegirMotivo(motivo) {
  _reclamoMotivo = motivo
  _reclamoMostrarPaso(3)

  const cont = document.getElementById('reclamo-pedidos')
  cont.innerHTML = '<p style="font-size:12px;color:var(--color-text-tertiary)">Cargando pedidos...</p>'

  const rol = await cargarRolUsuario()
  const clienteFiltro = await getClienteIdFiltro()

  // Filtrar pedidos según tipo:
  //  - producto/recepción: pedidos recibidos (etapa recibido/cobrado)
  //  - cobranza: pedidos que deben (no cobrados)
  let query = db.from('pedidos')
    .select('id, numero, total, etapa, estado_cobro, fecha_pedido, created_at, clientes(razon_social)')
    .not('etapa', 'eq', 'cancelado')
    .order('created_at', { ascending: false })
    .limit(60)

  if (clienteFiltro) query = query.eq('cliente_id', clienteFiltro)
  else if (rol === 'vendedor') query = query.eq('vendedor_id', usuarioActual.id)

  const { data: pedidos } = await query
  let lista = pedidos || []

  if (_reclamoTipo === 'problema_cobranza') {
    lista = lista.filter(p => !p.estado_cobro || p.estado_cobro === 'pendiente' || p.estado_cobro === 'parcial')
  } else {
    // recepción / producto → recibidos o cobrados
    lista = lista.filter(p => ['recibido', 'cobrado', 'enviado'].includes(p.etapa))
  }

  if (lista.length === 0) {
    cont.innerHTML = '<p style="font-size:12px;color:var(--color-text-tertiary)">No hay pedidos disponibles para este tipo de reclamo.</p>'
    return
  }

  cont.innerHTML = lista.map(p => `
    <label style="display:flex;justify-content:space-between;align-items:center;border:0.5px solid var(--color-border-tertiary);border-radius:8px;padding:9px 12px;font-size:13px;cursor:pointer">
      <span><input type="radio" name="reclamo-pedido" value="${p.id}" style="margin-right:8px" onchange="_reclamoPedidoId='${p.id}'">#${p.numero} · ${formatFecha(p.fecha_pedido||p.created_at)}${rol!=='cliente' ? ' · '+(p.clientes?.razon_social||'') : ''}</span>
      <span style="color:var(--color-text-tertiary)">${fmtM(Number(p.total))}</span>
    </label>`).join('')
}

async function confirmarReclamo() {
  if (!_reclamoPedidoId) { avisar('Elegí un pedido'); return }
  const desc = document.getElementById('reclamo-desc').value.trim()
  const fotoFile = document.getElementById('reclamo-foto').files[0]

  if (!desc) { avisar('Describí el problema'); return }
  if (!fotoFile) { avisar('La foto/adjunto es obligatoria'); return }

  const btn = document.getElementById('reclamo-btn')
  if (btn) { btn.disabled = true; btn.textContent = 'Enviando...' }

  // Subir foto
  const ext = fotoFile.name.split('.').pop()
  const path = `reclamo_${_reclamoPedidoId}_${Date.now()}.${ext}`
  const { error: upErr } = await db.storage.from('comprobantes').upload(path, fotoFile, { upsert: true })
  if (upErr) {
    if (btn) { btn.disabled = false; btn.innerHTML = '<i class="ti ti-send"></i> Enviar reclamo' }
    avisar('Error al subir la foto: ' + upErr.message)
    return
  }
  const { data: ud } = db.storage.from('comprobantes').getPublicUrl(path)
  const fotoUrl = ud.publicUrl

  const rolRep = await cargarRolUsuario()
  const info = tipoReclamoInfo(_reclamoTipo)
  const descCompleta = `${_reclamoMotivo} — ${desc}`

  // Guardar
  const { error } = await db.from('notificaciones_admin').insert({
    tipo:              _reclamoTipo,
    titulo:            `Reclamo: ${_reclamoMotivo}`,
    mensaje:           `${info.icono} ${info.label}: ${descCompleta}`,
    pedido_id:         _reclamoPedidoId,
    leida:             false,
    estado_problema:   'pendiente',
    reportado_por:     usuarioActual?.id,
    reportado_por_rol: rolRep,
    foto_url:          fotoUrl
  })

  if (error) {
    if (btn) { btn.disabled = false; btn.innerHTML = '<i class="ti ti-send"></i> Enviar reclamo' }
    avisar('Error al enviar el reclamo: ' + error.message)
    return
  }

  await registrarHistorial(_reclamoPedidoId, 'reclamo_' + _reclamoTipo, `${info.label} (${_reclamoMotivo}): ${desc} | foto: ${fotoUrl}`)

  // Notificar a la otra parte
  if (rolRep === 'cliente') {
    const { data: ped } = await db.from('pedidos').select('vendedor_id, numero').eq('id', _reclamoPedidoId).single()
    if (ped?.vendedor_id) {
      await db.from('notificaciones').insert({
        cliente_id: ped.vendedor_id, tipo: _reclamoTipo,
        titulo: `Nuevo reclamo — Pedido #${ped.numero}`, mensaje: `${info.label}: ${_reclamoMotivo}`, leida: false
      })
    }
  } else {
    const { data: ped } = await db.from('pedidos').select('cliente_id, numero').eq('id', _reclamoPedidoId).single()
    if (ped?.cliente_id) {
      await db.from('notificaciones').insert({
        cliente_id: ped.cliente_id, tipo: _reclamoTipo,
        titulo: `Reclamo en tu Pedido #${ped.numero}`, mensaje: `${info.label}: ${_reclamoMotivo}`, leida: false
      })
    }
  }

  if (btn) { btn.disabled = false; btn.innerHTML = '<i class="ti ti-send"></i> Enviar reclamo' }
  cerrarModalReclamo()
  avisar('✅ Reclamo enviado correctamente.')
  try { await cargarPendientes() } catch(e) {}
}


// ════════════════════════════════════════════════
// GESTIÓN DE USUARIOS (empresa/admin)
// ════════════════════════════════════════════════
let _usrPendientes = [], _usrActivos = []

async function cargarUsuarios() {
  // Traer todos los perfiles
  const { data: perfiles, error } = await db.from('perfiles')
    .select('id, nombre_completo, rol, telefono, activo, cliente_id, created_at, reg_cuit, reg_condicion_iva, reg_email, reg_direccion, reg_provincia, reg_localidad')
    .order('created_at', { ascending: false })

  if (error) { console.error('Error usuarios:', error); return }

  // Pendientes = activo false (recién registrados, sin aprobar)
  _usrPendientes = (perfiles || []).filter(p => p.activo === false)
  // Activos = activo true y con rol asignado
  _usrActivos = (perfiles || []).filter(p => p.activo !== false && p.rol)

  // Badges
  const bp = document.getElementById('usr-badge-pendientes')
  const ba = document.getElementById('usr-badge-activos')
  if (bp) { bp.textContent = _usrPendientes.length; bp.style.display = _usrPendientes.length ? 'inline' : 'none' }
  if (ba) { ba.textContent = _usrActivos.length; ba.style.display = _usrActivos.length ? 'inline' : 'none' }

  // Badge del menú (pendientes)
  const navBadge = document.getElementById('nav-usuarios-badge')
  if (navBadge) { navBadge.textContent = _usrPendientes.length; navBadge.style.display = _usrPendientes.length ? 'inline' : 'none' }

  renderUsuariosPendientes()
  renderUsuariosActivos()
}

function cambiarPestanaUsuarios(cual) {
  const esPend = cual === 'pendientes'
  document.getElementById('usr-pest-pendientes')?.classList.toggle('activa', esPend)
  document.getElementById('usr-pest-activos')?.classList.toggle('activa', !esPend)
  document.getElementById('usr-tab-pendientes').style.display = esPend ? 'block' : 'none'
  document.getElementById('usr-tab-activos').style.display = esPend ? 'none' : 'block'
}

function renderUsuariosPendientes() {
  const el = document.getElementById('usr-tab-pendientes')
  if (!el) return
  if (_usrPendientes.length === 0) {
    el.innerHTML = '<p class="vacio" style="padding:40px 20px;text-align:center">No hay usuarios pendientes de aprobación</p>'
    return
  }
  el.innerHTML = _usrPendientes.map(u => `
    <div class="problema-card" style="border-left:3px solid #ba7517">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:10px">
        <div>
          <div style="font-size:14px;font-weight:600">${u.nombre_completo || 'Sin nombre'}</div>
          <div style="font-size:11px;color:var(--color-text-tertiary);margin-top:2px">${u.telefono || 'Sin teléfono'}</div>
          <div style="font-size:10px;color:var(--color-text-tertiary);margin-top:2px">Registrado ${formatFechaHora(u.created_at)}</div>
        </div>
        <span style="background:#faeeda;color:#633806;border-radius:6px;font-size:10px;padding:2px 8px;white-space:nowrap"><i class="ti ti-clock" aria-hidden="true"></i> Pendiente</span>
      </div>
      <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
        <select id="usr-rol-${u.id}" onchange="usrToggleVinculoCliente('${u.id}')" style="flex:1;min-width:120px;border:0.5px solid var(--color-border-tertiary);border-radius:8px;padding:8px;font-size:12px">
          <option value="">Asignar rol...</option>
          <option value="cliente">Cliente</option>
          <option value="vendedor">Vendedor</option>
          <option value="empresa">Empresa</option>
          <option value="admin">Admin</option>
        </select>
        <button onclick="aprobarUsuario('${u.id}')" style="background:#1d9e75;color:white;border:none;border-radius:8px;padding:9px 16px;font-size:12px;font-weight:600;cursor:pointer"><i class="ti ti-check" aria-hidden="true"></i> Activar</button>
        <button onclick="rechazarUsuario('${u.id}')" style="background:#fff;color:#e24b4a;border:0.5px solid #f0c4c4;border-radius:8px;padding:9px 12px;font-size:12px;cursor:pointer"><i class="ti ti-x" aria-hidden="true"></i></button>
      </div>
      <div id="usr-vinculo-${u.id}" style="display:none;margin-top:10px">
        <div style="font-size:11px;color:var(--color-text-secondary);margin-bottom:6px">¿Cliente nuevo o ya existe?</div>
        <div style="display:flex;gap:8px;margin-bottom:12px">
          <button type="button" id="usr-modo-nuevo-${u.id}" onclick="usrModoCliente('${u.id}','nuevo')" style="flex:1;border:2px solid var(--color-marca);background:#e6f4fb;color:var(--color-marca-oscuro);border-radius:8px;padding:9px;font-size:12px;font-weight:600;cursor:pointer"><i class="ti ti-plus" aria-hidden="true"></i> Cliente nuevo</button>
          <button type="button" id="usr-modo-existe-${u.id}" onclick="usrModoCliente('${u.id}','existe')" style="flex:1;border:0.5px solid var(--color-border-tertiary);background:#fff;color:var(--color-text-secondary);border-radius:8px;padding:9px;font-size:12px;cursor:pointer"><i class="ti ti-link" aria-hidden="true"></i> Ya existe</button>
        </div>

        <div id="usr-existe-wrap-${u.id}" style="display:none">
          <div style="font-size:11px;color:var(--color-text-secondary);margin-bottom:4px">Elegí la ficha de cliente</div>
          <select id="usr-cliente-${u.id}" style="width:100%;border:0.5px solid var(--color-border-tertiary);border-radius:8px;padding:8px;font-size:12px;margin-bottom:10px">
            <option value="">Cargando clientes...</option>
          </select>
        </div>

        <div style="font-size:11px;color:var(--color-text-secondary);margin-bottom:4px">Vendedor que lo atiende</div>
        <select id="usr-vendedor-${u.id}" style="width:100%;border:0.5px solid var(--color-border-tertiary);border-radius:8px;padding:8px;font-size:12px">
          <option value="">Cargando vendedores...</option>
        </select>
      </div>
    </div>`).join('')
}

// Modo cliente nuevo o existente
function usrModoCliente(userId, modo) {
  const bNuevo = document.getElementById('usr-modo-nuevo-' + userId)
  const bExiste = document.getElementById('usr-modo-existe-' + userId)
  const existeWrap = document.getElementById('usr-existe-wrap-' + userId)
  const esNuevo = modo === 'nuevo'
  // estilos
  bNuevo.style.cssText = `flex:1;border:${esNuevo?'2px solid var(--color-marca)':'0.5px solid var(--color-border-tertiary)'};background:${esNuevo?'#e6f4fb':'#fff'};color:${esNuevo?'var(--color-marca-oscuro)':'var(--color-text-secondary)'};border-radius:8px;padding:9px;font-size:12px;font-weight:${esNuevo?'600':'400'};cursor:pointer`
  bExiste.style.cssText = `flex:1;border:${!esNuevo?'2px solid var(--color-marca)':'0.5px solid var(--color-border-tertiary)'};background:${!esNuevo?'#e6f4fb':'#fff'};color:${!esNuevo?'var(--color-marca-oscuro)':'var(--color-text-secondary)'};border-radius:8px;padding:9px;font-size:12px;font-weight:${!esNuevo?'600':'400'};cursor:pointer`
  if (existeWrap) existeWrap.style.display = esNuevo ? 'none' : 'block'
  // Guardar el modo elegido
  _usrModoCliente[userId] = modo
}

// Cuando elige rol 'cliente', mostrar el selector de ficha + vendedor
async function usrToggleVinculoCliente(userId) {
  const rol = document.getElementById('usr-rol-' + userId).value
  const wrap = document.getElementById('usr-vinculo-' + userId)
  if (!wrap) return
  if (rol === 'cliente') {
    wrap.style.display = 'block'
    // Cargar clientes (para modo "ya existe")
    const sel = document.getElementById('usr-cliente-' + userId)
    const { data: clientes } = await db.from('clientes').select('id, razon_social').order('razon_social')
    sel.innerHTML = '<option value="">Elegí el cliente...</option>' +
      (clientes || []).map(c => `<option value="${c.id}">${c.razon_social}</option>`).join('')
    // Cargar vendedores + opción empresa
    const selV = document.getElementById('usr-vendedor-' + userId)
    const { data: vendedores } = await db.from('perfiles').select('id, nombre_completo').eq('rol', 'vendedor').eq('activo', true).order('nombre_completo')
    selV.innerHTML = '<option value="empresa">La empresa (sin vendedor)</option>' +
      (vendedores || []).map(v => `<option value="${v.id}">${v.nombre_completo || 'Vendedor'}</option>`).join('')
    // Por defecto modo "nuevo"
    usrModoCliente(userId, 'nuevo')
  } else {
    wrap.style.display = 'none'
  }
}

async function aprobarUsuario(userId) {
  const rol = document.getElementById('usr-rol-' + userId).value
  if (!rol) { avisar('Elegí un rol para el usuario'); return }

  // Roles que no son cliente: activar directo
  if (rol !== 'cliente') {
    const { error } = await db.from('perfiles').update({ rol: rol, activo: true }).eq('id', userId)
    if (error) { avisar('Error al activar: ' + error.message); return }
    avisar('✅ Usuario activado correctamente')
    await cargarUsuarios()
    return
  }

  // Cliente: vendedor elegido
  const vendedorSel = document.getElementById('usr-vendedor-' + userId).value
  const nuevoVendedor = (vendedorSel && vendedorSel !== 'empresa') ? vendedorSel : null

  const modo = _usrModoCliente[userId] || 'nuevo'

  if (modo === 'existe') {
    // Vincular a ficha existente
    const clienteId = document.getElementById('usr-cliente-' + userId).value
    if (!clienteId) { avisar('Elegí a qué cliente vincular este usuario'); return }
    const { error: errCli } = await db.from('clientes').update({ vendedor_id: nuevoVendedor }).eq('id', clienteId)
    if (errCli) { avisar('Error al asignar vendedor: ' + errCli.message); return }
    const { error } = await db.from('perfiles').update({ rol: 'cliente', activo: true, cliente_id: clienteId }).eq('id', userId)
    if (error) { avisar('Error al activar: ' + error.message); return }
    avisar('✅ Cliente activado y vinculado correctamente')
    await cargarUsuarios()
  } else {
    // Cliente nuevo: abrir formulario de ficha precargado
    const u = _usrPendientes.find(x => x.id === userId)
    abrirFichaNuevoCliente(userId, u, nuevoVendedor)
  }
}

// Abrir el formulario de cliente para crear la ficha del usuario nuevo
async function abrirFichaNuevoCliente(userId, perfil, vendedorId) {
  _activandoUsuario = { userId, vendedorId }

  mostrarSeccion('clientes')
  abrirFormCliente(null)  // formulario en blanco para nuevo cliente
  await cargarProvincias()

  // Precargar todos los datos que la persona cargó al registrarse
  setTimeout(async () => {
    const set = (id, val) => { const e = document.getElementById(id); if (e && val) e.value = val }
    set('f-razon-social', perfil?.nombre_completo)
    set('f-cuit', perfil?.reg_cuit)
    set('f-telefono', perfil?.telefono)
    set('f-email', perfil?.reg_email)
    set('f-direccion', perfil?.reg_direccion)
    const ivaSel = document.getElementById('f-condicion-iva')
    if (ivaSel && perfil?.reg_condicion_iva) ivaSel.value = perfil.reg_condicion_iva
    // Provincia y localidad (la localidad necesita que primero se carguen las de esa provincia)
    if (perfil?.reg_provincia) {
      const provSel = document.getElementById('f-provincia')
      if (provSel) {
        provSel.value = perfil.reg_provincia
        await cargarLocalidades()
        const locSel = document.getElementById('f-localidad')
        if (locSel && perfil?.reg_localidad) locSel.value = perfil.reg_localidad
      }
    }
    const titulo = document.getElementById('titulo-form-cliente')
    if (titulo) titulo.textContent = 'Nuevo cliente (activar acceso)'
  }, 200)
}

async function rechazarUsuario(userId) {
  if (!await confirmar('¿Rechazar este registro? El usuario no podrá acceder.', 'Rechazar')) return
  // Marcar como inactivo (no se puede borrar de auth desde el cliente)
  const { error } = await db.from('perfiles').update({ activo: false }).eq('id', userId)
  if (error) { avisar('Error: ' + error.message); return }
  await cargarUsuarios()
}

function renderUsuariosActivos() {
  const el = document.getElementById('usr-tab-activos')
  if (!el) return
  if (_usrActivos.length === 0) {
    el.innerHTML = '<p class="vacio" style="padding:40px 20px;text-align:center">No hay usuarios activos</p>'
    return
  }
  const colorRol = {
    cliente:  { bg:'#e6f4fb', c:'#0a6ca0', t:'Cliente' },
    vendedor: { bg:'#e8f5e9', c:'#1d6a4f', t:'Vendedor' },
    empresa:  { bg:'#fff3e0', c:'#b45d00', t:'Empresa' },
    admin:    { bg:'#f3e8fd', c:'#6d28d9', t:'Admin' }
  }
  el.innerHTML = _usrActivos.map(u => {
    const cr = colorRol[u.rol] || { bg:'#f3f4f6', c:'#555', t:u.rol }
    const verClientes = (u.rol === 'vendedor' || u.rol === 'empresa')
    return `
    <div class="problema-card" style="display:flex;justify-content:space-between;align-items:center${verClientes ? ';cursor:pointer' : ''}"${verClientes ? ` onclick="abrirClientesUsuario('${u.id}','${u.rol}','${(u.nombre_completo||'').replace(/'/g,"\\'")}')"` : ''}>
      <div>
        <div style="font-size:14px;font-weight:600">${u.nombre_completo || 'Sin nombre'}</div>
        <div style="font-size:11px;color:var(--color-text-tertiary);margin-top:2px">${u.telefono || ''}</div>
        ${verClientes ? `<div style="font-size:11px;color:var(--color-text-info);margin-top:4px"><i class="ti ti-users" aria-hidden="true"></i> Ver clientes asignados</div>` : ''}
      </div>
      <div style="display:flex;gap:8px;align-items:center">
        <span style="background:${cr.bg};color:${cr.c};border-radius:6px;font-size:10px;padding:3px 9px">${cr.t}</span>
        <button onclick="event.stopPropagation();resetearPasswordUsuario('${u.id}','${u.nombre_completo||''}')" style="background:#fff;border:0.5px solid var(--color-border-tertiary);border-radius:8px;padding:6px 10px;font-size:11px;cursor:pointer;color:var(--color-text-secondary)"><i class="ti ti-key" aria-hidden="true"></i> Resetear</button>
        <button onclick="event.stopPropagation();desactivarUsuario('${u.id}')" style="background:#fff;border:0.5px solid #f0c4c4;border-radius:8px;padding:6px 10px;font-size:11px;cursor:pointer;color:#e24b4a">Desactivar</button>
      </div>
    </div>`
  }).join('')
}

// Resetear contraseña: necesitamos el email. Lo buscamos pidiéndolo (no está en perfiles).
async function resetearPasswordUsuario(userId, nombre) {
  const email = prompt(`Para resetear la contraseña de ${nombre}, ingresá su email:`)
  if (!email) return
  const { error } = await db.auth.resetPasswordForEmail(email.trim())
  if (error) { avisar('Error: ' + error.message); return }
  avisar(`✅ Se envió un email a ${email} para restablecer la contraseña.`)
}

async function desactivarUsuario(userId) {
  if (userId === usuarioActual.id) { avisar('No podés desactivar tu propia cuenta'); return }
  if (!await confirmar('¿Desactivar este usuario? No podrá acceder hasta que lo reactives.', 'Desactivar')) return
  const { error } = await db.from('perfiles').update({ activo: false }).eq('id', userId)
  if (error) { avisar('Error: ' + error.message); return }
  await cargarUsuarios()
}

// ── VER / REASIGNAR CLIENTES DE UN VENDEDOR O EMPRESA ──
let _clieUsrRol = null

async function abrirClientesUsuario(userId, rol, nombre) {
  document.getElementById('modal-clientes-usuario').style.display = 'flex'
  document.getElementById('clie-usr-titulo').textContent = rol === 'empresa'
    ? 'Clientes atendidos directamente por la empresa'
    : `Clientes de ${nombre}`
  _clieUsrRol = rol
  document.getElementById('clie-usr-lista').innerHTML = '<p class="vacio">Cargando...</p>'

  let q = db.from('clientes').select('id, razon_social').eq('activo', true).order('razon_social')
  q = rol === 'empresa' ? q.is('vendedor_id', null) : q.eq('vendedor_id', userId)
  const { data: clientes } = await q

  // Vendedores activos para el desplegable de reasignación
  const { data: vendedores } = await db.from('perfiles').select('id, nombre_completo').eq('rol', 'vendedor').eq('activo', true).order('nombre_completo')
  const opcionesVendedor = (vendedores || [])
    .filter(v => v.id !== userId)
    .map(v => `<option value="${v.id}">${v.nombre_completo || 'Sin nombre'}</option>`).join('')

  document.getElementById('clie-usr-destino').innerHTML = `
    <option value="empresa">Atendido directamente por la empresa</option>
    ${opcionesVendedor}`

  if (!clientes || clientes.length === 0) {
    document.getElementById('clie-usr-lista').innerHTML = '<p class="vacio">No tiene clientes asignados</p>'
    document.getElementById('clie-usr-acciones').style.display = 'none'
    return
  }

  document.getElementById('clie-usr-acciones').style.display = 'block'
  document.getElementById('clie-usr-lista').innerHTML = `
    <label style="display:flex;align-items:center;gap:8px;font-size:13px;padding:8px 0;border-bottom:0.5px solid var(--color-border-tertiary);margin-bottom:6px">
      <input type="checkbox" id="clie-usr-todos" onclick="document.querySelectorAll('.clie-usr-check').forEach(c=>c.checked=this.checked)">
      <b>Seleccionar todos</b>
    </label>
    ${clientes.map(c => `
      <label style="display:flex;align-items:center;gap:8px;font-size:13px;padding:6px 0">
        <input type="checkbox" class="clie-usr-check" value="${c.id}">
        ${c.razon_social}
      </label>`).join('')}`
}

function cerrarClientesUsuario() {
  document.getElementById('modal-clientes-usuario').style.display = 'none'
}

async function reasignarClientesSeleccionados() {
  const ids = Array.from(document.querySelectorAll('.clie-usr-check:checked')).map(c => c.value)
  if (ids.length === 0) { avisar('Seleccioná al menos un cliente'); return }
  const destino = document.getElementById('clie-usr-destino').value
  const nuevoVendedorId = destino === 'empresa' ? null : destino

  if (!await confirmar(`¿Reasignar ${ids.length} cliente(s)?`, 'Reasignar')) return

  const { error } = await db.from('clientes').update({ vendedor_id: nuevoVendedorId }).in('id', ids)
  if (error) { avisar('Error: ' + error.message); return }

  avisar('✅ Clientes reasignados correctamente')
  // Recargar la misma vista (si era de un vendedor, esos clientes ya no le pertenecen y desaparecen de la lista)
  const titulo = document.getElementById('clie-usr-titulo').textContent
  if (_clieUsrRol === 'empresa') {
    abrirClientesUsuario(null, 'empresa', '')
  } else {
    cerrarClientesUsuario()
  }
}


// Calcula los kg del mes de todos los clientes visibles para el rol (para el dashboard)
async function calcularObjetivosDashboard(rol) {
  const ahora = new Date()
  const primerDia = new Date(ahora.getFullYear(), ahora.getMonth(), 1).toISOString().split('T')[0]

  let qClientes = db.from('clientes').select('id, razon_social, objetivo_kg_mensual, vendedor_id').eq('activo', true)
  if (rol === 'vendedor') qClientes = qClientes.eq('vendedor_id', usuarioActual.id)

  const qPedidos = db.from('pedidos').select('cliente_id, total_kg, etapa, fecha_pedido')
    .in('etapa', ['recibido', 'cobrado']).gte('fecha_pedido', primerDia)

  const [{ data: clientes }, { data: pedidos }] = await Promise.all([qClientes, qPedidos])

  const kgPorCliente = {}
  ;(pedidos || []).forEach(p => {
    kgPorCliente[p.cliente_id] = (kgPorCliente[p.cliente_id] || 0) + (Number(p.total_kg) || 0)
  })

  return (clientes || []).map(c => ({
    id:       c.id,
    nombre:   c.razon_social,
    objetivo: Number(c.objetivo_kg_mensual) || 0,
    kg:       kgPorCliente[c.id] || 0
  }))
}

// Renderiza la sección de objetivos del dashboard.
// Vendedor: lista completa de sus clientes (con objetivo primero, % desc; después sin objetivo, kg desc).
// Empresa/admin: tarjeta resumen + top 3 destacados, con link al detalle completo en Clientes.
function renderObjetivosDashboard(lista, rol) {
  if (!lista || lista.length === 0) return ''

  const conObjetivo = lista.filter(c => c.objetivo > 0)
    .map(c => ({ ...c, pct: Math.min(100, Math.round((c.kg / c.objetivo) * 100)) }))
    .sort((a, b) => b.pct - a.pct)
  const sinObjetivo = lista.filter(c => c.objetivo <= 0).sort((a, b) => b.kg - a.kg)

  if (conObjetivo.length === 0 && sinObjetivo.length === 0) return ''

  // ── Empresa / admin: resumen + top 3 ────────────
  if (rol !== 'vendedor') {
    const cumplidos   = conObjetivo.filter(c => c.pct >= 100).length
    const pctGeneral  = conObjetivo.length > 0
      ? Math.round(conObjetivo.reduce((s, c) => s + c.pct, 0) / conObjetivo.length)
      : 0
    const top3 = conObjetivo.slice(0, 3)

    const filaTop3 = c => `
      <div onclick="event.stopPropagation(); irAFichaDesdeDashboard('${c.id}')" style="display:flex;align-items:center;justify-content:space-between;padding:8px 0;border-top:0.5px solid var(--color-border-tertiary);cursor:pointer">
        <div style="font-size:13px;color:var(--color-text-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-right:12px">${c.nombre}</div>
        <div style="display:flex;align-items:center;gap:6px;flex-shrink:0">
          <span style="font-size:12px;font-weight:600;color:${c.pct >= 100 ? '#0f6e56' : 'var(--color-marca-oscuro)'}">${c.pct}%</span>
          <i class="ti ti-chevron-right" style="color:var(--color-text-tertiary);font-size:16px" aria-hidden="true"></i>
        </div>
      </div>`

    return `
      <div onclick="mostrarSeccion('clientes')" style="background:var(--color-background-primary);border:0.5px solid var(--color-border-tertiary);border-radius:12px;padding:16px;margin-bottom:16px;cursor:pointer">
        <div style="font-size:11px;font-weight:500;color:var(--color-text-secondary);text-transform:uppercase;letter-spacing:.04em;margin-bottom:14px;display:flex;align-items:center;gap:6px"><i class="ti ti-target-arrow" aria-hidden="true"></i> Objetivos del mes</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:14px">
          <div>
            <div style="font-size:22px;font-weight:500;color:#0f6e56">${cumplidos} / ${conObjetivo.length}</div>
            <div style="font-size:12px;color:var(--color-text-tertiary);margin-top:2px">cumplieron su objetivo</div>
          </div>
          <div>
            <div style="font-size:22px;font-weight:500;color:var(--color-text-primary)">${sinObjetivo.length}</div>
            <div style="font-size:12px;color:var(--color-text-tertiary);margin-top:2px">sin objetivo asignado</div>
          </div>
        </div>
        ${conObjetivo.length > 0 ? `
        <div style="background:var(--color-border-tertiary);border-radius:20px;height:6px;overflow:hidden;margin-bottom:${top3.length > 0 ? '4px' : '14px'}">
          <div style="width:${pctGeneral}%;height:100%;background:#1d9e75;border-radius:20px"></div>
        </div>` : ''}
        ${top3.map(filaTop3).join('')}
        <div style="display:flex;align-items:center;justify-content:space-between;font-size:12px;color:#378add;font-weight:600;margin-top:${top3.length > 0 ? '12px' : '0'}">
          Ver detalle por cliente
          <i class="ti ti-chevron-right" style="font-size:16px" aria-hidden="true"></i>
        </div>
      </div>`
  }

  // ── Vendedor: lista completa de sus clientes ────
  const filaConObjetivo = c => `
    <div onclick="irAFichaDesdeDashboard('${c.id}')" style="display:flex;align-items:center;justify-content:space-between;padding:10px 0;border-top:0.5px solid var(--color-border-tertiary);cursor:pointer">
      <div style="flex:1;min-width:0;margin-right:12px">
        <div style="font-size:13px;font-weight:500;color:var(--color-text-primary);margin-bottom:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${c.nombre}</div>
        <div style="background:var(--color-border-tertiary);border-radius:20px;height:6px;overflow:hidden;width:100%;max-width:180px">
          <div style="width:${c.pct}%;height:100%;background:${c.pct >= 100 ? '#1d9e75' : '#378add'};border-radius:20px"></div>
        </div>
      </div>
      <div style="text-align:right;flex-shrink:0">
        <span style="font-size:12px;font-weight:600;color:${c.pct >= 100 ? '#0f6e56' : 'var(--color-marca-oscuro)'};white-space:nowrap">${c.kg.toLocaleString('es-AR')} / ${c.objetivo.toLocaleString('es-AR')} kg</span>
        <i class="ti ti-chevron-right" style="display:block;color:var(--color-text-tertiary);font-size:16px;margin-left:auto;margin-top:2px" aria-hidden="true"></i>
      </div>
    </div>`

  const filaSinObjetivo = c => `
    <div onclick="irAFichaDesdeDashboard('${c.id}')" style="display:flex;align-items:center;justify-content:space-between;padding:8px 0;cursor:pointer">
      <div style="font-size:13px;color:var(--color-text-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-right:12px">${c.nombre}</div>
      <div style="display:flex;align-items:center;gap:6px;flex-shrink:0">
        <span style="font-size:12px;color:var(--color-text-secondary);white-space:nowrap">${c.kg.toLocaleString('es-AR')} kg</span>
        <i class="ti ti-chevron-right" style="color:var(--color-text-tertiary);font-size:16px" aria-hidden="true"></i>
      </div>
    </div>`

  return `
    <div style="background:var(--color-background-primary);border:0.5px solid var(--color-border-tertiary);border-radius:12px;padding:16px;margin-bottom:16px">
      <div style="font-size:11px;font-weight:500;color:var(--color-text-secondary);text-transform:uppercase;letter-spacing:.04em;margin-bottom:14px;display:flex;align-items:center;gap:6px"><i class="ti ti-target-arrow" aria-hidden="true"></i> Objetivos del mes — kg comprados</div>
      <div style="max-height:340px;overflow-y:auto">
        ${conObjetivo.map(filaConObjetivo).join('')}
        ${sinObjetivo.length > 0 ? `<div style="font-size:10px;color:var(--color-text-tertiary);text-transform:uppercase;letter-spacing:.04em;padding:12px 0 4px;border-top:0.5px solid var(--color-border-tertiary)">Sin objetivo asignado</div>` : ''}
        ${sinObjetivo.map(filaSinObjetivo).join('')}
      </div>
    </div>`
}

// Navega a la ficha de un cliente haciendo clic en su barrita desde el dashboard
function irAFichaDesdeDashboard(id) {
  mostrarSeccion('clientes')
  setTimeout(() => abrirFichaCliente(id), 150)
}

// ════════════════════════════════════════════════
// OBJETIVO MENSUAL EN KG (barra de progreso por cliente)
// ════════════════════════════════════════════════

// Calcula los kg acumulados del mes actual para un cliente (pedidos recibidos/cobrados)
async function calcularKgMesCliente(clienteId) {
  const ahora = new Date()
  const primerDia = new Date(ahora.getFullYear(), ahora.getMonth(), 1).toISOString().split('T')[0]
  const { data: pedidos } = await db.from('pedidos')
    .select('total_kg, etapa, fecha_pedido')
    .eq('cliente_id', clienteId)
    .in('etapa', ['recibido', 'cobrado'])
    .gte('fecha_pedido', primerDia)
  let kg = 0, cant = 0
  ;(pedidos || []).forEach(p => { kg += Number(p.total_kg) || 0; cant++ })
  return { kg, cant }
}

// Renderiza la barra de objetivo. modo: 'cliente' (solo ve) o 'gestion' (puede editar)
function renderBarraObjetivo(clienteId, objetivoKg, kgMes, cantPedidos, modo) {
  const obj = Number(objetivoKg) || 0
  const kg = Number(kgMes) || 0
  const mesNombre = new Date().toLocaleDateString('es-AR', { month: 'long', year: 'numeric' })
  const puedeEditar = (modo === 'gestion')

  if (obj > 0) {
    const pct = Math.min(100, Math.round((kg / obj) * 100))
    const cumplido = kg >= obj
    const falta = Math.max(0, obj - kg)
    return `
      <div style="background:#fff;border-radius:12px;padding:18px;margin-bottom:16px;border:0.5px solid var(--color-border-tertiary)">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
          <div style="font-size:13px;font-weight:600;color:var(--color-marca-oscuro)"><i class="ti ti-target-arrow" aria-hidden="true"></i> Objetivo del mes</div>
          ${cumplido
            ? '<span style="background:#e8f6ef;color:#0f6b4d;font-size:10px;padding:2px 8px;border-radius:6px;font-weight:600"><i class="ti ti-check" aria-hidden="true"></i> CUMPLIDO</span>'
            : `<span style="font-size:11px;color:var(--color-text-tertiary);text-transform:capitalize">${mesNombre}</span>`}
        </div>
        <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px">
          <span style="font-size:22px;font-weight:700;color:#1d9e75">${kg.toLocaleString('es-AR')} kg</span>
          <span style="font-size:13px;color:var(--color-text-tertiary)">de ${obj.toLocaleString('es-AR')} kg</span>
        </div>
        <div style="background:#e8eaed;border-radius:20px;height:14px;overflow:hidden;margin-bottom:6px">
          <div style="width:${pct}%;height:100%;background:linear-gradient(90deg,#1d9e75,#37b88a);border-radius:20px;transition:width .4s"></div>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:11px">
          <span style="color:#1d9e75;font-weight:600">${pct}% completado</span>
          ${cumplido
            ? '<span style="color:#1d9e75;font-weight:600"><i class="ti ti-trophy" aria-hidden="true"></i> ¡Objetivo alcanzado!</span>'
            : `<span style="color:var(--color-text-tertiary)">Faltan ${falta.toLocaleString('es-AR')} kg</span>`}
        </div>
        ${puedeEditar ? `<button onclick="abrirEditarObjetivo('${clienteId}', ${obj})" style="margin-top:12px;width:100%;background:#fff;border:1px solid var(--color-border-tertiary);border-radius:8px;padding:8px;font-size:12px;color:var(--color-text-secondary);cursor:pointer"><i class="ti ti-edit" aria-hidden="true"></i> Editar objetivo</button>` : ''}
      </div>`
  } else {
    // Sin objetivo: solo acumulado
    return `
      <div style="background:#fff;border-radius:12px;padding:18px;margin-bottom:16px;border:0.5px solid var(--color-border-tertiary)">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
          <div style="font-size:13px;font-weight:600;color:var(--color-marca-oscuro)"><i class="ti ti-package" aria-hidden="true"></i> Comprado este mes</div>
          <span style="font-size:11px;color:var(--color-text-tertiary);text-transform:capitalize">${mesNombre}</span>
        </div>
        <div style="font-size:22px;font-weight:700;color:var(--color-marca-oscuro);margin-bottom:4px">${kg.toLocaleString('es-AR')} kg</div>
        <div style="font-size:12px;color:var(--color-text-tertiary);margin-bottom:${puedeEditar ? '12px' : '0'}">en ${cantPedidos} pedido${cantPedidos !== 1 ? 's' : ''} recibido${cantPedidos !== 1 ? 's' : ''}</div>
        ${puedeEditar ? `<button onclick="abrirEditarObjetivo('${clienteId}', 0)" style="width:100%;background:#eef7fc;border:1px solid #b3ddf2;border-radius:8px;padding:8px;font-size:12px;color:var(--color-marca-oscuro);cursor:pointer;font-weight:600"><i class="ti ti-target-arrow" aria-hidden="true"></i> Asignar objetivo mensual</button>` : ''}
      </div>`
  }
}

// Modal simple para asignar/editar objetivo (solo empresa/vendedor)
async function abrirEditarObjetivo(clienteId, objetivoActual) {
  const valor = prompt('Objetivo mensual en kg para este cliente (poné 0 para quitar el objetivo):', objetivoActual || '')
  if (valor === null) return
  const num = parseFloat(valor)
  if (isNaN(num) || num < 0) { avisar('Ingresá un número válido'); return }
  const { error } = await db.from('clientes').update({ objetivo_kg_mensual: num }).eq('id', clienteId)
  if (error) { avisar('Error al guardar el objetivo: ' + error.message); return }
  avisar(num > 0 ? `✅ Objetivo de ${num.toLocaleString('es-AR')} kg guardado.` : '✅ Objetivo quitado.')
  // Refrescar la vista actual
  if (rolUsuarioActual === 'cliente') { cargarInicioCliente() }
  else if (clienteEditandoId === clienteId) { abrirFichaCliente(clienteId) }
  else { cargarClientes() }
}

// ══════════════════════════════════════════════════
// COMISIONES
// ══════════════════════════════════════════════════
async function cargarComisionesInit() {
  // Solo admin/empresa
  const rol = await cargarRolUsuario()
  if (rol !== 'admin' && rol !== 'empresa') {
    document.getElementById('com-contenido').innerHTML = '<p class="vacio">No tenés acceso a esta sección.</p>'
    return
  }
  // Cargar vendedores en el selector
  const sel = document.getElementById('com-vendedor')
  const { data: vendedores } = await db.from('perfiles')
    .select('id, nombre_completo, pct_comision')
    .in('rol', ['vendedor', 'admin', 'empresa'])
    .order('nombre_completo')
  const vends = (vendedores || []).filter(v => Number(v.pct_comision) > 0)
  if (vends.length === 0) {
    document.getElementById('com-contenido').innerHTML = '<p class="vacio">No hay vendedores con comisión configurada. Asigná un % de comisión en la ficha del vendedor.</p>'
    sel.innerHTML = ''
    return
  }
  sel.innerHTML = vends.map(v => `<option value="${v.id}" data-pct="${v.pct_comision}">${v.nombre_completo} (${v.pct_comision}%)</option>`).join('')

  // Fechas por defecto: mes actual
  const hoy = new Date()
  const primerDia = new Date(hoy.getFullYear(), hoy.getMonth(), 1).toISOString().split('T')[0]
  const ultimoDia = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0).toISOString().split('T')[0]
  document.getElementById('com-desde').value = primerDia
  document.getElementById('com-hasta').value = ultimoDia

  cargarComisiones()
}

async function cargarComisiones() {
  const sel = document.getElementById('com-vendedor')
  if (!sel || !sel.value) return
  const vendedorId = sel.value
  const pct = Number(sel.options[sel.selectedIndex].dataset.pct) || 0
  const desde = document.getElementById('com-desde').value
  const hasta = document.getElementById('com-hasta').value
  const cont = document.getElementById('com-contenido')
  cont.innerHTML = '<p class="vacio">Cargando...</p>'

  // Traer TODOS los pedidos del vendedor ya facturados en adelante (no cancelados).
  // No filtramos por fecha acá: lo pendiente se ve siempre completo.
  const { data: pedidos } = await db.from('pedidos')
    .select('id, numero, total, etapa, estado_cobro, fecha_pedido, clientes(razon_social)')
    .eq('vendedor_id', vendedorId)
    .neq('estado', 'cancelado')
    .in('etapa', ['facturado', 'enviado', 'recibido', 'cobrado'])

  // Traer las comisiones ya pagadas de esos pedidos
  const ids = (pedidos || []).map(p => p.id)
  let pagadasMap = {}
  if (ids.length > 0) {
    const { data: pagadas } = await db.from('comisiones_pagadas').select('*').in('pedido_id', ids)
    ;(pagadas || []).forEach(c => { pagadasMap[c.pedido_id] = c })
  }

  // Clasificar
  const proyectadas = []  // facturado/entregado, no cobrado completo (NO cuenta al total)
  const porPagar    = []  // cobrado completo, comisión no pagada
  const pagadas     = []  // comisión pagada (se filtran por fecha de pago abajo)
  ;(pedidos || []).forEach(p => {
    const comision = Number(p.total) * (pct / 100)
    const item = { ...p, comision }
    if (pagadasMap[p.id]) {
      pagadas.push({ ...item, pagada: pagadasMap[p.id] })
    } else if (p.estado_cobro === 'cobrado') {
      porPagar.push(item)
    } else {
      proyectadas.push(item)
    }
  })

  // Las PAGADAS se filtran por el rango de fechas (fecha en que se pagó la comisión)
  const pagadasFiltradas = pagadas.filter(p => {
    const f = (p.pagada.created_at || '').split('T')[0]
    if (desde && f < desde) return false
    if (hasta && f > hasta) return false
    return true
  })

  const totPorPagar    = porPagar.reduce((s, p) => s + p.comision, 0)
  const totPagadas     = pagadasFiltradas.reduce((s, p) => s + p.comision, 0)
  const totProyectadas = proyectadas.reduce((s, p) => s + p.comision, 0)
  // "Comisiones generadas" = las que ya se ganaron (pedido cobrado): por pagar + pagadas del período
  const totGeneradas   = totPorPagar + totPagadas

  const filaPedido = (p, tipo) => `
    <div class="com-item" onclick="irAlPedidoComision('${p.id}')" style="cursor:pointer">
      <div class="com-item-info">
        <b>Pedido #${p.numero}</b> · ${p.clientes?.razon_social || '-'} <i class="ti ti-external-link" style="font-size:12px;color:var(--color-text-tertiary)" aria-hidden="true"></i>
        <div class="com-item-sub">Total $${Number(p.total).toLocaleString('es-AR')} · ${pct}%${tipo === 'pagada' && p.pagada ? ' · pagada ' + formatFecha(p.pagada.created_at) : ''}${tipo === 'porpagar' ? ' · cobrado' : ''}</div>
      </div>
      <div class="com-item-monto">
        <span class="com-monto-val ${tipo === 'pagada' ? 'verde' : ''}">$${Math.round(p.comision).toLocaleString('es-AR')}</span>
        ${tipo === 'porpagar' ? `<button class="com-btn-pagar" onclick="event.stopPropagation(); marcarComisionPagada('${p.id}','${sel.value}',${p.comision},${pct})">Marcar pagada</button>` : ''}
      </div>
    </div>`

  cont.innerHTML = `
    <div class="com-totales-v2">
      <div class="com-tot-principal">
        <div class="com-tot-label">Comisiones generadas <span style="color:var(--color-text-tertiary)">(pedidos cobrados)</span></div>
        <div class="com-tot-val" style="color:#1d9e75;font-size:24px">$${Math.round(totGeneradas).toLocaleString('es-AR')}</div>
        <div class="com-tot-sub">lo que ganó en el período</div>
      </div>
      <div class="com-tot-fila">
        <div class="com-tot-card" style="border-left:4px solid #0d8fd1">
          <div class="com-tot-label">Ya pagadas</div>
          <div class="com-tot-val" style="color:#0d8fd1">$${Math.round(totPagadas).toLocaleString('es-AR')}</div>
          <div class="com-tot-sub">ya recibió</div>
        </div>
        <div class="com-tot-card" style="border-left:4px solid #d68910">
          <div class="com-tot-label">Pendiente de cobro</div>
          <div class="com-tot-val" style="color:#ba7517">$${Math.round(totProyectadas).toLocaleString('es-AR')}</div>
          <div class="com-tot-sub">facturado sin cobrar</div>
        </div>
      </div>
    </div>

    <div class="com-grupo">
      <div class="com-grupo-tit"><i class="ti ti-cash" aria-hidden="true"></i> Cobradas — se pueden pagar <span class="com-count">${porPagar.length}</span></div>
      ${porPagar.length ? porPagar.map(p => filaPedido(p, 'porpagar')).join('') : '<p class="vacio">Ninguna</p>'}
    </div>

    <div class="com-grupo">
      <div class="com-grupo-tit"><i class="ti ti-hourglass" aria-hidden="true"></i> Pendiente de cobro <span class="com-count">${proyectadas.length}</span></div>
      <div class="com-grupo-nota">Facturado/entregado, el cliente todavía no pagó. No suma a lo generado hasta cobrarse.</div>
      ${proyectadas.length ? proyectadas.map(p => filaPedido(p, 'proyectada')).join('') : '<p class="vacio">Ninguna</p>'}
    </div>

    <div class="com-grupo">
      <div class="com-grupo-tit"><i class="ti ti-circle-check" aria-hidden="true"></i> Pagadas <span class="com-count">${pagadasFiltradas.length}</span></div>
      <div class="com-grupo-nota">Filtradas por el rango de fechas seleccionado arriba.</div>
      ${pagadasFiltradas.length ? pagadasFiltradas.map(p => filaPedido(p, 'pagada')).join('') : '<p class="vacio">Ninguna en este período</p>'}
    </div>`
}

// Ir al pedido real desde la comisión
function irAlPedidoComision(pedidoId) {
  mostrarSeccion('pedidos')
  setTimeout(() => abrirPedido(pedidoId), 250)
}

async function marcarComisionPagada(pedidoId, vendedorId, monto, pct) {
  const ok = await confirmar(`¿Marcar como pagada la comisión de $${Math.round(monto).toLocaleString('es-AR')}?`, 'Marcar pagada')
  if (!ok) return
  const { error } = await db.from('comisiones_pagadas').insert({
    pedido_id: pedidoId, vendedor_id: vendedorId,
    monto: monto, pct_aplicado: pct, pagada_por: usuarioActual.id
  })
  if (error) { avisar('Error: ' + error.message); return }
  cargarComisiones()
}

// ══════════════════════════════════════════════════
// ANÁLISIS (evolución mensual, general y por cliente)
// ══════════════════════════════════════════════════
let _anVista = 'general'
let _anDatosCache = null

function setAnVista(v) {
  _anVista = v
  document.getElementById('an-tab-general').classList.toggle('activa', v === 'general')
  document.getElementById('an-tab-cliente').classList.toggle('activa', v === 'cliente')
  document.getElementById('an-cliente-sel').style.display = v === 'cliente' ? '' : 'none'
  cargarAnalisis()
}

async function cargarAnalisisInit() {
  const rol = await cargarRolUsuario()
  if (rol === 'cliente') {
    document.getElementById('an-contenido').innerHTML = '<p class="vacio">No tenés acceso a esta sección.</p>'
    return
  }
  // Cargar clientes en el selector (para la vista por cliente)
  const sel = document.getElementById('an-cliente-sel')
  let qCli = db.from('clientes').select('id, razon_social, objetivo_kg_mensual').eq('activo', true).order('razon_social')
  if (rol === 'vendedor') qCli = qCli.eq('vendedor_id', usuarioActual.id)
  const { data: clientes } = await qCli
  sel.innerHTML = (clientes || []).map(c => `<option value="${c.id}" data-obj="${c.objetivo_kg_mensual || 0}">${c.razon_social}</option>`).join('')
  _anClientes = clientes || []
  setAnVista('general')
}

let _anClientes = []

// Trae todos los pedidos (no cancelados) y arma los datos por mes
async function _anTraerPedidos(clienteId) {
  const rol = await cargarRolUsuario()
  // Últimos 12 meses
  const hoy = new Date()
  const inicio = new Date(hoy.getFullYear(), hoy.getMonth() - 11, 1).toISOString().split('T')[0]
  let q = db.from('pedidos')
    .select('id, numero, total, total_kg, etapa, estado_cobro, fecha_pedido, cliente_id, vendedor_id')
    .neq('estado', 'cancelado')
    .in('etapa', ['facturado', 'enviado', 'recibido', 'cobrado'])
    .gte('fecha_pedido', inicio)
  if (clienteId) q = q.eq('cliente_id', clienteId)
  if (rol === 'vendedor') q = q.eq('vendedor_id', usuarioActual.id)
  const { data: pedidos } = await q

  // % de comisión del vendedor (para comisiones). Si es admin, usamos el del vendedor de cada pedido.
  const { data: perfiles } = await db.from('perfiles').select('id, pct_comision')
  const pctMap = {}
  ;(perfiles || []).forEach(p => { pctMap[p.id] = Number(p.pct_comision) || 0 })

  // Comisiones pagadas (para "cobradas")
  const ids = (pedidos || []).map(p => p.id)
  let comPagadas = {}
  if (ids.length) {
    const { data: cp } = await db.from('comisiones_pagadas').select('pedido_id, monto').in('pedido_id', ids)
    ;(cp || []).forEach(c => { comPagadas[c.pedido_id] = Number(c.monto) })
  }
  return { pedidos: pedidos || [], pctMap, comPagadas }
}

// Agrupa por mes (clave YYYY-MM)
function _anAgrupar(pedidos, pctMap, comPagadas) {
  const meses = {}
  const hoy = new Date()
  // Inicializar los últimos 12 meses en cero
  for (let i = 11; i >= 0; i--) {
    const d = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1)
    const clave = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`
    meses[clave] = { clave, fecha: d, pedidos: 0, vendido: 0, kg: 0, comGen: 0, comCobr: 0 }
  }
  pedidos.forEach(p => {
    const clave = (p.fecha_pedido || '').slice(0, 7)
    if (!meses[clave]) return
    const m = meses[clave]
    m.pedidos++
    m.vendido += Number(p.total) || 0
    m.kg += Number(p.total_kg) || 0
    const pct = pctMap[p.vendedor_id] || 0
    const comision = (Number(p.total) || 0) * (pct / 100)
    if (p.estado_cobro === 'cobrado') m.comGen += comision
    if (comPagadas[p.id]) m.comCobr += comPagadas[p.id]
  })
  return Object.values(meses).sort((a,b) => a.fecha - b.fecha)
}

const _MESES_CORTO = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic']
const _MESES_LARGO = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre']

async function cargarAnalisis() {
  const cont = document.getElementById('an-contenido')
  cont.innerHTML = '<p class="vacio">Cargando...</p>'
  const clienteId = _anVista === 'cliente' ? document.getElementById('an-cliente-sel').value : null
  if (_anVista === 'cliente' && !clienteId) { cont.innerHTML = '<p class="vacio">Elegí un cliente.</p>'; return }

  const { pedidos, pctMap, comPagadas } = await _anTraerPedidos(clienteId)
  const datos = _anAgrupar(pedidos, pctMap, comPagadas)

  if (_anVista === 'general') {
    cont.innerHTML = _anRenderGeneral(datos)
  } else {
    const objSel = Number(document.getElementById('an-cliente-sel').selectedOptions[0]?.dataset.obj) || 0
    cont.innerHTML = _anRenderCliente(datos, objSel)
  }
  // Inicializar el gráfico detallado con los últimos 4 meses
  _anRangoIdx = [Math.max(0, datos.length - 4), datos.length - 1]
  _anDatosMeses = datos
  _anDibujarDetalle()
}

let _anDatosMeses = []
let _anRangoIdx = [0, 0]

function _anRenderGeneral(datos) {
  const totVendido = datos.reduce((s,m) => s+m.vendido, 0)
  const totPedidos = datos.reduce((s,m) => s+m.pedidos, 0)
  const totComGen  = datos.reduce((s,m) => s+m.comGen, 0)
  const totComCobr = datos.reduce((s,m) => s+m.comCobr, 0)
  // Crecimiento: primer semestre vs segundo
  const mitad = Math.floor(datos.length/2)
  const v1 = datos.slice(0, mitad).reduce((s,m)=>s+m.vendido,0)
  const v2 = datos.slice(mitad).reduce((s,m)=>s+m.vendido,0)
  const crec = v1 > 0 ? Math.round(((v2-v1)/v1)*100) : 0

  return `
    <div class="an-kpis">
      <div class="an-kpi"><div class="an-kpi-lbl">Vendido (12m)</div><div class="an-kpi-val">${fmtM(totVendido)}</div><div class="an-kpi-sub ${crec>=0?'up':'down'}">${crec>=0?'▲':'▼'} ${Math.abs(crec)}% semestral</div></div>
      <div class="an-kpi"><div class="an-kpi-lbl">Pedidos</div><div class="an-kpi-val">${totPedidos}</div><div class="an-kpi-sub">prom ${(totPedidos/12).toFixed(1)}/mes</div></div>
      <div class="an-kpi"><div class="an-kpi-lbl">Com. generadas</div><div class="an-kpi-val">${fmtM(totComGen)}</div></div>
      <div class="an-kpi"><div class="an-kpi-lbl">Com. cobradas</div><div class="an-kpi-val" style="color:#1d9e75">${fmtM(totComCobr)}</div></div>
    </div>

    <div class="an-card">
      <div class="an-card-head">
        <span class="an-card-tit">Detalle por mes</span>
        <div class="an-rango">
          <select id="an-rango-desde" onchange="_anCambiarRango()"></select>
          <span>a</span>
          <select id="an-rango-hasta" onchange="_anCambiarRango()"></select>
        </div>
      </div>
      <div class="an-leyenda">
        <span><span class="an-lg" style="background:#e0873a"></span> Kg vendidos</span>
        <span><span class="an-lg" style="background:#0d8fd1"></span> Facturado ($)</span>
      </div>
      <div id="an-grafico-detalle"></div>
    </div>

    <div class="an-card">
      <span class="an-card-tit">Evolución anual — 12 meses</span>
      <div class="an-leyenda"><span><span class="an-lg" style="background:#0d8fd1"></span> Facturado ($)</span></div>
      ${_anGraficoAnual(datos)}
    </div>

    <div class="an-card" style="overflow-x:auto">
      <span class="an-card-tit">Tabla mensual</span>
      <table class="an-tabla">
        <thead><tr><th>Mes</th><th>Pedidos</th><th>Kg</th><th>Vendido</th><th>Com. gen.</th><th>Com. cobr.</th><th>Var.</th></tr></thead>
        <tbody>
          ${datos.slice().reverse().map((m, i, arr) => {
            const ant = arr[i+1]
            const varr = ant && ant.vendido > 0 ? Math.round(((m.vendido-ant.vendido)/ant.vendido)*100) : null
            return `<tr>
              <td class="l">${_MESES_CORTO[m.fecha.getMonth()]} ${m.fecha.getFullYear()}</td>
              <td>${m.pedidos}</td>
              <td>${m.kg.toLocaleString('es-AR',{maximumFractionDigits:0})}</td>
              <td>$${m.vendido.toLocaleString('es-AR',{maximumFractionDigits:0})}</td>
              <td>$${Math.round(m.comGen).toLocaleString('es-AR')}</td>
              <td>$${Math.round(m.comCobr).toLocaleString('es-AR')}</td>
              <td class="${varr===null?'':varr>=0?'up':'down'}">${varr===null?'—':(varr>=0?'+':'')+varr+'%'}</td>
            </tr>`
          }).join('')}
        </tbody>
      </table>
    </div>`
}

function _anRenderCliente(datos, objetivo) {
  // Cumplimiento promedio últimos 3 meses
  const ult3 = datos.slice(-3)
  const cumpls = objetivo > 0 ? ult3.map(m => (m.kg/objetivo)*100) : []
  const cumplProm = cumpls.length ? Math.round(cumpls.reduce((a,b)=>a+b,0)/cumpls.length) : 0
  // Tendencia (comparar primeros 6 vs últimos 6 en kg)
  const mitad = Math.floor(datos.length/2)
  const k1 = datos.slice(0,mitad).reduce((s,m)=>s+m.kg,0)
  const k2 = datos.slice(mitad).reduce((s,m)=>s+m.kg,0)
  const tend = k2 > k1*1.05 ? 'creciente' : (k2 < k1*0.95 ? 'decreciente' : 'estable')
  const tendColor = tend==='creciente'?'#1d9e75':(tend==='decreciente'?'#c0392b':'#888')
  const tendIcon = tend==='creciente'?'ti-trending-up':(tend==='decreciente'?'ti-trending-down':'ti-minus')

  // Totales de comisiones del cliente (12 meses)
  const totComGen  = datos.reduce((s,m) => s+m.comGen, 0)
  const totComCobr = datos.reduce((s,m) => s+m.comCobr, 0)
  const totVendido = datos.reduce((s,m) => s+m.vendido, 0)

  return `
    <div class="an-kpis">
      <div class="an-kpi"><div class="an-kpi-lbl">Vendido (12m)</div><div class="an-kpi-val">${fmtM(totVendido)}</div></div>
      <div class="an-kpi"><div class="an-kpi-lbl">Kg (12m)</div><div class="an-kpi-val">${datos.reduce((s,m)=>s+m.kg,0).toLocaleString('es-AR',{maximumFractionDigits:0})}</div></div>
      <div class="an-kpi"><div class="an-kpi-lbl">Com. generadas</div><div class="an-kpi-val">${fmtM(totComGen)}</div></div>
      <div class="an-kpi"><div class="an-kpi-lbl">Com. cobradas</div><div class="an-kpi-val" style="color:#1d9e75">${fmtM(totComCobr)}</div></div>
    </div>

    <div class="an-card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:8px">
        <span class="an-card-tit">Objetivo mensual: ${objetivo>0?objetivo.toLocaleString('es-AR')+' kg':'sin objetivo'}</span>
        <span style="font-size:12px;color:${tendColor};font-weight:600"><i class="ti ${tendIcon}"></i> Tendencia: ${tend}</span>
      </div>
      ${objetivo>0?`<div style="font-size:12px;color:#888">Cumplimiento promedio últimos 3 meses: <b style="color:#222">${cumplProm}%</b></div>`:''}
    </div>

    <div class="an-card">
      <div class="an-card-head">
        <span class="an-card-tit">Detalle por mes</span>
        <div class="an-rango">
          <select id="an-rango-desde" onchange="_anCambiarRango()"></select>
          <span>a</span>
          <select id="an-rango-hasta" onchange="_anCambiarRango()"></select>
        </div>
      </div>
      <div class="an-leyenda">
        <span><span class="an-lg" style="background:#e0873a"></span> Kg vendidos</span>
        <span><span class="an-lg" style="background:#0d8fd1"></span> Facturado ($)</span>
      </div>
      <div id="an-grafico-detalle"></div>
    </div>

    <div class="an-card" style="overflow-x:auto">
      <span class="an-card-tit">Tabla mensual</span>
      <table class="an-tabla">
        <thead><tr><th>Mes</th><th>Pedidos</th><th>Kg</th>${objetivo>0?'<th>Objetivo</th><th>Cumpl.</th>':''}<th>Vendido</th><th>Com. gen.</th><th>Com. cobr.</th></tr></thead>
        <tbody>
          ${datos.slice().reverse().map(m => {
            const cumpl = objetivo>0 ? Math.round((m.kg/objetivo)*100) : null
            const cc = cumpl===null?'':cumpl>=100?'up':cumpl>=70?'warn':'down'
            return `<tr>
              <td class="l">${_MESES_CORTO[m.fecha.getMonth()]} ${m.fecha.getFullYear()}</td>
              <td>${m.pedidos}</td>
              <td>${m.kg.toLocaleString('es-AR',{maximumFractionDigits:0})}</td>
              ${objetivo>0?`<td>${objetivo.toLocaleString('es-AR')}</td><td class="${cc}" style="font-weight:600">${cumpl}%</td>`:''}
              <td>$${m.vendido.toLocaleString('es-AR',{maximumFractionDigits:0})}</td>
              <td>$${Math.round(m.comGen).toLocaleString('es-AR')}</td>
              <td>$${Math.round(m.comCobr).toLocaleString('es-AR')}</td>
            </tr>`
          }).join('')}
        </tbody>
      </table>
    </div>`
}

// Gráfico anual: barras simples de facturado (12 meses)
function _anGraficoAnual(datos) {
  const max = Math.max(...datos.map(m => m.vendido), 1)
  return `<div class="an-anual">
    ${datos.map(m => `
      <div class="an-anual-col">
        <div class="an-anual-bar" style="height:${Math.round((m.vendido/max)*100)}px" title="${_MESES_LARGO[m.fecha.getMonth()]}: $${m.vendido.toLocaleString('es-AR')}"></div>
        <span class="an-anual-lbl">${_MESES_CORTO[m.fecha.getMonth()]}</span>
      </div>`).join('')}
  </div>`
}

// Gráfico detallado: 2 barras (kg naranja, plata azul) por mes en el rango elegido
function _anDibujarDetalle() {
  const cont = document.getElementById('an-grafico-detalle')
  if (!cont) return
  // Poblar los selectores de rango
  const selD = document.getElementById('an-rango-desde')
  const selH = document.getElementById('an-rango-hasta')
  if (selD && selD.options.length === 0) {
    const opts = _anDatosMeses.map((m,i) => `<option value="${i}">${_MESES_CORTO[m.fecha.getMonth()]} ${m.fecha.getFullYear()}</option>`).join('')
    selD.innerHTML = opts; selH.innerHTML = opts
    selD.value = _anRangoIdx[0]; selH.value = _anRangoIdx[1]
  }
  const [a, b] = _anRangoIdx
  const rango = _anDatosMeses.slice(a, b+1)
  if (rango.length === 0) { cont.innerHTML = '<p class="vacio">Rango inválido</p>'; return }
  const maxKg = Math.max(...rango.map(m=>m.kg), 1)
  const maxV  = Math.max(...rango.map(m=>m.vendido), 1)

  cont.innerHTML = `<div class="an-det">
    ${rango.map(m => `
      <div class="an-det-mes">
        <div class="an-det-barras">
          <div class="an-det-b">
            <span class="an-det-val" style="color:#e0873a">${m.kg>0?m.kg.toLocaleString('es-AR',{maximumFractionDigits:0}):''}</span>
            <div class="an-det-bar" style="height:${Math.round((m.kg/maxKg)*130)}px;background:#e0873a" title="${m.kg.toLocaleString('es-AR')} kg"></div>
          </div>
          <div class="an-det-b">
            <span class="an-det-val" style="color:#0d8fd1">${m.vendido>0?fmtAbrev(m.vendido):''}</span>
            <div class="an-det-bar" style="height:${Math.round((m.vendido/maxV)*130)}px;background:#0d8fd1" title="$${m.vendido.toLocaleString('es-AR')}"></div>
          </div>
        </div>
        <span class="an-det-lbl">${_MESES_CORTO[m.fecha.getMonth()]}</span>
      </div>`).join('')}
  </div>`
}

function _anCambiarRango() {
  const d = parseInt(document.getElementById('an-rango-desde').value)
  const h = parseInt(document.getElementById('an-rango-hasta').value)
  if (d > h) { avisar('El mes "desde" no puede ser mayor que "hasta"'); return }
  _anRangoIdx = [d, h]
  _anDibujarDetalle()
}
