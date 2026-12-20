// Site oficial: movimento leve e sem bibliotecas. Nenhum dado sai do navegador.
document.documentElement.classList.add('js');
(function () {
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia('(pointer: fine)').matches;
  var root = document.documentElement;
  var top = document.getElementById('top');
  var bar = document.querySelector('.progress');

  // Entradas ao aparecer na tela.
  var els = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window) || reduce) {
    els.forEach(function (e) { e.classList.add('in'); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px' });
    els.forEach(function (e) { io.observe(e); });
  }

  // Números que contam até o valor.
  document.querySelectorAll('[data-count]').forEach(function (el) {
    var end = +el.getAttribute('data-count'), pre = el.getAttribute('data-prefix') || '';
    if (reduce || !('IntersectionObserver' in window)) return;
    var start = end === 0 ? 99 : 0;
    el.textContent = pre + start;
    var o = new IntersectionObserver(function (en) {
      if (!en[0].isIntersecting) return; o.disconnect();
      var t0 = performance.now(), dur = 1400;
      (function step(t) {
        var k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
        el.textContent = pre + Math.round(start + (end - start) * e);
        if (k < 1) requestAnimationFrame(step);
      })(t0);
    }, { threshold: .6 });
    o.observe(el);
  });

  // História: o celular troca de tela conforme o passo no centro da tela.
  var steps = [].slice.call(document.querySelectorAll('.story-step'));
  var screens = [].slice.call(document.querySelectorAll('[data-screen]'));
  var dots = [].slice.call(document.querySelectorAll('[data-dot]'));
  function setStep(n) {
    steps.forEach(function (s, i) { s.classList.toggle('active', i === n); });
    screens.forEach(function (s, i) { s.classList.toggle('on', i === n); });
    dots.forEach(function (s, i) { s.classList.toggle('on', i === n); });
  }
  if (steps.length) setStep(0);

  var shot = document.querySelector('[data-scrollshot]');
  var shotImg = shot && shot.querySelector('img');
  var line = document.querySelector('.steps');

  function onScroll() {
    var y = window.scrollY, vh = window.innerHeight;
    if (top) top.classList.toggle('scrolled', y > 8);
    if (bar) bar.style.setProperty('--p', Math.min(1, y / Math.max(1, root.scrollHeight - vh)).toFixed(4));
    if (steps.length) {
      var best = 0, bestD = Infinity;
      steps.forEach(function (s, i) { var r = s.getBoundingClientRect(); var d = Math.abs(r.top + r.height / 2 - vh / 2); if (d < bestD) { bestD = d; best = i; } });
      setStep(best);
    }
    if (shot && shotImg && !reduce) {
      var r = shot.getBoundingClientRect();
      var k = Math.min(1, Math.max(0, (vh - r.top) / (vh + r.height)));
      var view = shot.querySelector('.viewport').clientHeight;
      var max = Math.max(0, shotImg.clientHeight - view);
      shot.style.setProperty('--shot', (max * k).toFixed(1));
    }
    if (line) {
      var lr = line.getBoundingClientRect();
      line.style.setProperty('--line', Math.min(1, Math.max(0, (vh * .85 - lr.top) / (lr.height + vh * .3))).toFixed(3));
    }
  }
  var ticking = false;
  window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(function () { ticking = false; onScroll(); }); } }, { passive: true });
  window.addEventListener('resize', onScroll);
  onScroll();

  // Vídeos: param com movimento reduzido; a assinatura toca quando aparece.
  document.querySelectorAll('video').forEach(function (v) {
    if (reduce) { v.removeAttribute('autoplay'); v.pause(); }
  });
  var sig = document.querySelector('[data-play-on-view]');
  if (sig && !reduce && 'IntersectionObserver' in window) {
    var so = new IntersectionObserver(function (en) {
      if (en[0].isIntersecting) { sig.preload = 'auto'; sig.currentTime = 0; var p = sig.play(); if (p && p.catch) p.catch(function () {}); }
    }, { threshold: .5 });
    so.observe(sig);
  }

  if (reduce || !finePointer) return;

  // Profundidade dos celulares seguindo o mouse.
  var stage = document.querySelector('[data-parallax]');
  if (stage) {
    var layers = stage.querySelectorAll('.layer');
    stage.closest('.hero').addEventListener('mousemove', function (e) {
      var x = e.clientX / window.innerWidth - .5, yy = e.clientY / window.innerHeight - .5;
      layers.forEach(function (l) { var d = +l.getAttribute('data-depth'); l.style.transform = 'translate(' + (x * d) + 'px,' + (yy * d) + 'px)'; });
    });
  }
  // Botões magnéticos e cartões que inclinam.
  document.querySelectorAll('.magnetic').forEach(function (b) {
    b.addEventListener('mousemove', function (e) { var r = b.getBoundingClientRect(); b.style.transform = 'translate(' + ((e.clientX - r.left - r.width / 2) * .18) + 'px,' + ((e.clientY - r.top - r.height / 2) * .3) + 'px)'; });
    b.addEventListener('mouseleave', function () { b.style.transform = ''; });
  });
  document.querySelectorAll('.tilt').forEach(function (c) {
    c.addEventListener('mousemove', function (e) { var r = c.getBoundingClientRect(); var x = (e.clientX - r.left) / r.width - .5, yy = (e.clientY - r.top) / r.height - .5; c.style.transform = 'perspective(800px) rotateX(' + (-yy * 6) + 'deg) rotateY(' + (x * 8) + 'deg) translateY(-4px)'; });
    c.addEventListener('mouseleave', function () { c.style.transform = ''; });
  });
})();
