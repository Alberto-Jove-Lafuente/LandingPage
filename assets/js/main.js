/* Hazlo Fácil con Montse — lógica del cuestionario (vanilla JS, sin dependencias) */
(function () {
  'use strict';

  /* =====================================================================
     ENVÍO DE RESPUESTAS POR CORREO (WPForms + WP Mail SMTP, en el propio WordPress)
     La página de WordPress incluye un formulario de WPForms oculto, "Test web (landing)"
     (ID 2621), insertado con el shortcode de WPForms. Al terminar el test, este script
     rellena ese formulario y lo envía; WPForms manda el correo a Montse.
     campos = ID de cada campo dentro de WPForms. Si cambias el formulario, actualízalos.
     Si la página NO tiene el formulario (p. ej. la copia de borrador en GitHub Pages),
     el test funciona pero no envía nada (aviso en la consola del navegador).
     ===================================================================== */
  var CONFIG = {
    campos: { nombre: 1, email: 2, curso: 3, descripcion: 4, probado: 5, busqueda: 6 },
    esperaMs: 20000
  };

  var form = document.getElementById('cuestionarioForm');
  if (!form) return;

  var steps = Array.prototype.slice.call(form.querySelectorAll('.cuestionario-step'));
  var datosIndex = steps.findIndex(function (s) { return s.getAttribute('data-paso') === 'datos'; });
  var status = document.getElementById('cuestionarioEstado');
  var errorBox = document.getElementById('errorDatos');
  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var current = 0;
  var timer = null;
  var enviando = false;

  function show(index, moveFocus) {
    current = Math.max(0, Math.min(steps.length - 1, index));
    steps.forEach(function (step, i) {
      var active = i === current;
      step.hidden = !active;
      step.classList.toggle('activo', active);
    });
    var heading = steps[current].querySelector('h2');
    // El foco ya anuncia cada pregunta; la región live solo avisa del final
    if (status && moveFocus && current === steps.length - 1) status.textContent = 'Test completado';
    if (moveFocus && heading) heading.focus({ preventScroll: true });
  }

  function next() { if (current < steps.length - 1) show(current + 1, true); }
  function prev() { clearTimeout(timer); if (current > 0) show(current - 1, true); }

  function mostrarError(msg, campo) {
    errorBox.textContent = msg;
    errorBox.hidden = false;
    if (campo) { campo.setAttribute('aria-invalid', 'true'); campo.focus(); }
  }
  function limpiarError() {
    errorBox.hidden = true;
    errorBox.textContent = '';
    Array.prototype.forEach.call(form.querySelectorAll('[aria-invalid]'), function (el) { el.removeAttribute('aria-invalid'); });
  }

  function validarDatos() {
    var nombre = form.elements['nombre'];
    var email = form.elements['email'];
    var priv = form.elements['privacidad'];
    limpiarError();
    var partes = nombre.value.trim().split(/\s+/).filter(Boolean);
    if (partes.length < 2) { mostrarError('Escribe tu nombre y apellidos para que Montse sepa de quién son las respuestas.', nombre); return false; }
    if (!email.value.trim() || !email.validity.valid) { mostrarError('Escribe un correo electrónico válido para que podamos contactar contigo.', email); return false; }
    if (!priv.checked) { mostrarError('Necesitas aceptar la política de privacidad para continuar.', priv); return false; }
    return true;
  }

  function elegido(nombre) {
    var r = form.querySelector('input[name="' + nombre + '"]:checked');
    return r ? r.value : '(sin responder)';
  }

  function enviarRespuestas() {
    return new Promise(function (resolve, reject) {
      var wf = document.querySelector('form.wpforms-form');
      var $ = window.jQuery;
      if (!wf || !$) { reject(new Error('sin_wpforms')); return; }
      var f = form.elements;
      var val = {
        nombre: f['nombre'].value.trim(),
        email: f['email'].value.trim(),
        curso: elegido('curso'),
        descripcion: f['descripcion'].value.trim() || '(sin responder)',
        probado: elegido('probado'),
        busqueda: elegido('busqueda')
      };
      Object.keys(CONFIG.campos).forEach(function (k) {
        var el = wf.querySelector('[name="wpforms[fields][' + CONFIG.campos[k] + ']"]');
        if (el) el.value = val[k];
      });
      var $wf = $(wf);
      var fin = false;
      var t = setTimeout(ko, CONFIG.esperaMs);
      function limpiar() { clearTimeout(t); $wf.off('wpformsAjaxSubmitSuccess.test wpformsAjaxSubmitFailed.test'); }
      function ok() { if (fin) return; fin = true; limpiar(); resolve(); }
      function ko() { if (fin) return; fin = true; limpiar(); reject(new Error('fallo')); }
      $wf.on('wpformsAjaxSubmitSuccess.test', ok);
      $wf.on('wpformsAjaxSubmitFailed.test', ko);
      if (wf.requestSubmit) wf.requestSubmit(); else $wf.trigger('submit');
    });
  }

  function enviar() {
    if (enviando || !validarDatos()) return;
    var boton = form.querySelector('[data-enviar]');
    if (!document.querySelector('form.wpforms-form')) {
      console.warn('[Test] No hay formulario de WPForms en esta página: las respuestas NO se envían (normal fuera de WordPress).');
      next();
      return;
    }
    enviando = true;
    boton.disabled = true;
    boton.textContent = 'Enviando…';
    enviarRespuestas().then(function () {
      next();
    }).catch(function () {
      mostrarError('No hemos podido enviar tus respuestas. Revisa tu conexión e inténtalo de nuevo. Si sigue fallando, escríbenos a montse.contreras@hazlofacilconmontse.com');
    }).then(function () {
      enviando = false;
      boton.disabled = false;
      boton.textContent = 'Continuar';
    });
  }

  // Opciones: auto-avance (click también se dispara al volver a elegir la misma opción)
  form.addEventListener('click', function (e) {
    var t = e.target;
    // Auto-avance solo con ratón/táctil (detail>0). Con teclado, las flechas no saltan: se avanza con Intro.
    if (t.closest('.cuestionario-opcion')) {
      // Clic real de ratón/táctil: detail > 0. La etiqueta lanza luego un 2º clic automático
      // sobre el radio con detail 0 (y las flechas del teclado también), que se ignora.
      if (e.detail > 0) {
        clearTimeout(timer);
        timer = setTimeout(next, reducedMotion ? 0 : 300);
      }
    } else if (t.closest('[data-enviar]')) {
      enviar();
    } else if (t.closest('[data-continuar]')) {
      next();
    } else if (t.closest('[data-volver]')) {
      prev();
    }
  });

  form.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target.matches('input[type="radio"]') && e.target.checked) {
      e.preventDefault();
      next();
    } else if (e.key === 'Enter' && current === datosIndex && e.target.matches('input[type="text"], input[type="email"]')) {
      e.preventDefault();
      enviar();
    }
  });

  // Intro en los campos del paso de datos envía el paso; el envío nativo del formulario queda bloqueado
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (current === datosIndex) enviar();
  });

  show(0, false);
})();

/* Carruseles: deslizar con dedo/rueda/teclado (scroll-snap) y flechas */
(function () {
  'use strict';
  Array.prototype.forEach.call(document.querySelectorAll('[data-carrusel]'), function (root) {
    var pista = root.querySelector('.carrusel-pista');
    var prev = root.querySelector('[data-prev]');
    var next = root.querySelector('[data-next]');
    if (!pista || !prev || !next) return;
    function paso() {
      var item = pista.querySelector(':scope > :not([hidden])');
      return item ? item.getBoundingClientRect().width + 20 : pista.clientWidth * 0.8;
    }
    function actualizar() {
      var max = pista.scrollWidth - pista.clientWidth - 2;
      prev.setAttribute('aria-disabled', pista.scrollLeft <= 2 ? 'true' : 'false');
      next.setAttribute('aria-disabled', pista.scrollLeft >= max ? 'true' : 'false');
    }
    prev.addEventListener('click', function () { pista.scrollBy({ left: -paso() }); });
    next.addEventListener('click', function () { pista.scrollBy({ left: paso() }); });
    pista.addEventListener('scroll', actualizar, { passive: true });
    window.addEventListener('resize', actualizar);
    actualizar();
  });
})();

/* Opiniones: filtros por tema (carpetas), carrusel y visor */
(function () {
  'use strict';
  var sec = document.getElementById('opiniones');
  if (!sec) return;
  var botones = Array.prototype.slice.call(sec.querySelectorAll('[data-filtro]'));
  var tarjetas = Array.prototype.slice.call(sec.querySelectorAll('[data-cat]'));
  var estado = sec.querySelector('[data-estado]');
  var pista = sec.querySelector('.carrusel-pista');
  var visor = sec.querySelector('.visor');
  var filtro = 'familias';
  function pintar() {
    var total = 0;
    tarjetas.forEach(function (c) {
      var ok = (' ' + c.getAttribute('data-cat') + ' ').indexOf(' ' + filtro + ' ') > -1;
      if (ok) total++;
      c.hidden = !ok;
    });
    botones.forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-filtro') === filtro ? 'true' : 'false'); });
    if (estado) estado.textContent = total + ' mensajes';
    if (pista) {
      pista.scrollTo({ left: 0, behavior: 'instant' });
      pista.dispatchEvent(new Event('scroll'));
    }
  }
  botones.forEach(function (b) { b.addEventListener('click', function () { filtro = b.getAttribute('data-filtro'); pintar(); }); });
  if (visor) if (visor.showModal) {
    var grande = visor.querySelector('img');
    sec.addEventListener('click', function (e) {
      var b = e.target.closest('[data-ampliar]');
      if (!b) return;
      var img = b.querySelector('img');
      grande.src = img.currentSrc || img.src;
      grande.alt = img.alt;
      visor.showModal();
      visor.scrollTop = 0;
    });
    visor.addEventListener('click', function (e) { if (e.target === visor || e.target.closest('[data-cerrar]')) visor.close(); });
  }
  pintar();
})();

/* Método 360º: el carrusel sigue al tren */
(function () {
  'use strict';
  var c = document.querySelector('.m360-carrusel');
  if (!c) return;
  if (!window.IntersectionObserver) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var pista = c.querySelector('.carrusel-pista');
  var tarjetas = c.querySelectorAll('.m360-paso');
  var num = c.querySelector('.m360-num');
  if (!num) return;
  if (!num.getAnimations) return;
  var visible = false, primera = true, ultimo = -1, pausaHasta = 0;
  new IntersectionObserver(function (e) {
    visible = e[0].isIntersecting;
    if (!visible) return;
    ultimo = -1;
    if (primera) {
      primera = false;
      c.getAnimations({ subtree: true }).forEach(function (a) { a.currentTime = 0; });
    }
  }, { threshold: 0.35 }).observe(c);
  ['touchstart', 'pointerdown', 'wheel'].forEach(function (n) {
    c.addEventListener(n, function () { pausaHasta = Date.now() + 12000; }, { passive: true });
  });
  setInterval(function () {
    if (!visible) return;
    if (pausaHasta > Date.now()) { ultimo = -1; return; }
    var a = num.getAnimations()[0];
    if (!a) return;
    var i = Math.floor((a.currentTime % 24000) / 6000);
    if (i === ultimo) return;
    ultimo = i;
    if (!(pista.scrollWidth > pista.clientWidth + 5)) return;
    var k = tarjetas[i];
    var izq = pista.scrollLeft + k.getBoundingClientRect().left - pista.getBoundingClientRect().left - (pista.clientWidth - k.offsetWidth) / 2;
    pista.scrollTo({ left: Math.max(0, izq), behavior: 'smooth' });
  }, 400);
})();

/* Ventana de llamada gratuita: recoge los datos, los envía con WPForms (2621) y abre Cal.com */
(function () {
  'use strict';
  var CAL = 'https://cal.com/hazlo-facil-con-montse-80qq5f/45min';
  var dlg = document.getElementById('llamada');
  if (!dlg) return;
  if (!dlg.showModal) return;
  var form = document.getElementById('llamadaForm');
  var error = dlg.querySelector('.llamada-error');
  var boton = dlg.querySelector('.llamada-enviar');
  var enviando = false;

  Array.prototype.forEach.call(document.querySelectorAll('a.cta-btn'), function (a) {
    if (a.textContent.toLowerCase().indexOf('llamada gratuita') === -1) return;
    a.addEventListener('click', function (e) {
      e.preventDefault();
      dlg.showModal();
      dlg.scrollTop = 0;
    });
  });

  dlg.addEventListener('click', function (e) { if (e.target === dlg || e.target.closest('[data-cerrar]')) dlg.close(); });
  window.addEventListener('pageshow', function (e) { if (e.persisted) window.location.reload(); });

  function fallo(msg, campo) {
    error.textContent = msg;
    error.hidden = false;
    if (campo) campo.focus();
  }

  function terminar() {
    enviando = false;
    boton.disabled = false;
    boton.textContent = 'Elegir día y hora';
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (enviando) return;
    var f = form.elements;
    error.hidden = true;
    if (f['botcheck'].value) return;
    var nombre = f['nombre'].value.trim();
    if (2 > nombre.split(/\s+/).filter(Boolean).length) return fallo('Escribe tu nombre y apellidos.', f['nombre']);
    var telefono = f['telefono'].value.trim();
    if (9 > telefono.replace(/\D/g, '').length) return fallo('Escribe un teléfono válido.', f['telefono']);
    if (!f['email'].value.trim() || !f['email'].validity.valid) return fallo('Escribe un correo electrónico válido.', f['email']);
    if (!f['curso'].value) return fallo('Elige el curso de tu hij@.', f['curso']);
    if (!f['descripcion'].value.trim()) return fallo('Cuéntame brevemente qué le está ocurriendo.', f['descripcion']);
    if (!f['privacidad'].checked) return fallo('Necesitas aceptar la política de privacidad.', f['privacidad']);

    var wf = document.querySelector('form.wpforms-form');
    var $ = window.jQuery;
    var sinEnvio = 'No hemos podido enviar tus datos. Inténtalo de nuevo o escríbenos a montse.contreras@hazlofacilconmontse.com';
    if (!wf || !$) return fallo(sinEnvio);
    var valores = {
      1: nombre,
      2: f['email'].value.trim(),
      3: f['curso'].value,
      4: 'TELÉFONO: ' + telefono + '\n\nQUÉ LE OCURRE: ' + f['descripcion'].value.trim(),
      5: '(formulario de llamada gratuita)',
      6: '(formulario de llamada gratuita)'
    };
    Object.keys(valores).forEach(function (id) {
      var el = wf.querySelector('[name="wpforms[fields][' + id + ']"]');
      if (el) el.value = valores[id];
    });
    enviando = true;
    boton.disabled = true;
    boton.textContent = 'Enviando…';
    var $wf = $(wf);
    var fin = false;
    var t = setTimeout(ko, 20000);
    function limpiar() { clearTimeout(t); $wf.off('.llamada'); }
    function ok() { if (fin) return; fin = true; limpiar(); boton.textContent = 'Abriendo el calendario…'; window.location.assign(CAL); }
    function ko() { if (fin) return; fin = true; limpiar(); terminar(); fallo(sinEnvio); }
    $wf.on('wpformsAjaxSubmitSuccess.llamada', ok);
    $wf.on('wpformsAjaxSubmitFailed.llamada', ko);
    if (wf.requestSubmit) wf.requestSubmit(); else $wf.trigger('submit');
  });
})();
