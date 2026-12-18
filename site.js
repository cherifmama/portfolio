(function(){
  var doc = document;
  function $(s, r){ return (r || doc).querySelector(s); }
  function $$(s, r){ return Array.prototype.slice.call((r || doc).querySelectorAll(s)); }
  var lang = 'fr';
  try { if (localStorage.getItem('cm-lang') === 'en') lang = 'en'; } catch(e){}
  var setPauseLabel = function(){};
  var showReady = false, pauseBtn = null;

  /* ----- langue ----- */
  function applyLang(){
    $$('[data-fr]').forEach(function(el){
      var v = el.getAttribute('data-' + lang);
      if (v === null) return;
      if (el.hasAttribute('data-html')) el.innerHTML = v; else el.textContent = v;
    });
    doc.documentElement.lang = lang;
    $('#lang').textContent = lang === 'fr' ? 'EN' : 'FR';
    if (pauseBtn) setPauseLabel();
  }
  $('#lang').addEventListener('click', function(){
    lang = lang === 'fr' ? 'en' : 'fr';
    try { localStorage.setItem('cm-lang', lang); } catch(e){}
    applyLang();
    (window.CM_langHooks || []).forEach(function(f){ try{ f(lang); }catch(e){} });
  });

  /* ----- barre : le nom apparaît quand le titre sort de l'écran ----- */
  var bar = $('#bar');
  if (!$('#hero')){ bar.classList.add('solid'); $('#thread').classList.add('on'); }
  else if ('IntersectionObserver' in window){
    new IntersectionObserver(function(e){
      bar.classList.toggle('solid', !e[0].isIntersecting);
      $('#thread').classList.toggle('on', !e[0].isIntersecting);
    }, { rootMargin: '-64px 0px 0px 0px' }).observe($('#hero'));
  } else { bar.classList.add('solid'); }
  if (lang !== 'fr') applyLang();

  if (doc.getElementById('grid')) (function(){
  /* ----- filtres ----- */
  var figs = $$('.work');
  var buttons = $$('.filters button');
  function setFilter(f){
    buttons.forEach(function(b){ b.setAttribute('aria-pressed', String(b.getAttribute('data-filter') === f)); });
    figs.forEach(function(fg){
      var tags = fg.getAttribute('data-series').split(' ');
      fg.hidden = !(f === 'all' || tags.indexOf(f) > -1);
    });
    if (showReady) resetShow();
    popGrid();
  }
  function popGrid(){
    if ($('#grid').hidden) return;
    visible().forEach(function(fg, k){
      fg.classList.remove('pop'); void fg.offsetWidth;
      fg.style.setProperty('--d', Math.min(k, 9) * 0.06 + 's');
      fg.classList.add('pop');
    });
  }
  buttons.forEach(function(b){
    b.addEventListener('click', function(){ setFilter(b.getAttribute('data-filter')); });
  });
  // anciens liens (QR des badges) : #peinture et #sculpture
  function fromHash(){
    var h = location.hash.replace('#','');
    if (h === 'sculpture'){ setFilter('sculpture'); }
    else if (h === 'peinture'){ setFilter('all'); }
  }
  window.addEventListener('hashchange', fromHash);
  fromHash();

  /* ----- visionneuse ----- */
  var lb = $('#lb'), lbImg = $('#lb-img'), lbText = $('#lb-text'), lbCount = $('#lb-count');
  var cur = null, lastFocus = null;
  function visible(){ return figs.filter(function(f){ return !f.hidden; }); }
  function render(){
    var list = visible(), idx = list.indexOf(cur);
    var a = $('.work-img', cur), im = $('img', a);
    lbImg.src = im.getAttribute('src');
    lbImg.alt = im.alt;
    lbText.innerHTML = '';
    lbText.appendChild($('figcaption', cur).cloneNode(true));
    var d = $('.desc', cur);
    if (d){
      var c = d.cloneNode(true);
      c.hidden = false; c.className = 'lb-desc';
      lbText.appendChild(c);
    }
    lbCount.textContent = (idx + 1) + ' / ' + list.length;
    applyLang();
    $('.lb-side').scrollTop = 0;
  }
  function openLb(fg){
    cur = fg; lastFocus = doc.activeElement;
    lb.classList.add('open'); lb.setAttribute('aria-hidden', 'false');
    doc.body.style.overflow = 'hidden';
    render();
    $('#lb-close').focus();
    restartTimer();
  }
  function closeLb(){
    lb.classList.remove('open'); lb.setAttribute('aria-hidden', 'true');
    doc.body.style.overflow = '';
    if (lastFocus) lastFocus.focus();
    if (showReady){ var l = visible(), k = l.indexOf(cur); showAt(k < 0 ? 0 : k, true); }
  }
  function step(n){
    var list = visible();
    cur = list[(list.indexOf(cur) + n + list.length) % list.length];
    render();
  }
  $$('.work-img').forEach(function(a){
    a.addEventListener('click', function(e){
      e.preventDefault();
      openLb(a.closest('.work'));
    });
  });
  $('#lb-close').addEventListener('click', closeLb);
  $('#lb-prev').addEventListener('click', function(){ step(-1); });
  $('#lb-next').addEventListener('click', function(){ step(1); });
  doc.addEventListener('keydown', function(e){
    if (!lb.classList.contains('open')) return;
    if (e.key === 'Escape') closeLb();
    else if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === 'ArrowRight') step(1);
    else if (e.key === 'Tab'){
      var f = $$('button', lb);
      if (e.shiftKey && doc.activeElement === f[0]){ e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && doc.activeElement === f[f.length - 1]){ e.preventDefault(); f[0].focus(); }
    }
  });
  var x0 = null;
  $('#lb-stage').addEventListener('touchstart', function(e){ x0 = e.touches[0].clientX; }, { passive: true });
  $('#lb-stage').addEventListener('touchend', function(e){
    if (x0 === null) return;
    var dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1);
    x0 = null;
  });

  /* ----- diaporama : grande image + vignettes ----- */
  var stageImgs = $$('#show-stage img'), thumbsBox = $('#thumbs'), capBox = $('#show-cap'), cnt = $('#show-count');
  pauseBtn = $('#show-pause');
  var thumbBtns = [], sIdx = 0, front = 1, timer = null, inView = true, hovering = false, DELAY = 5500;
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var playing = !reduce;
  setPauseLabel = function(){
    pauseBtn.textContent = playing ? 'Pause' : (lang === 'fr' ? 'Lecture' : 'Play');
    pauseBtn.setAttribute('aria-pressed', String(!playing));
  };
  function canRun(){ return playing && inView && !hovering && !doc.hidden && !lb.classList.contains('open') && thumbBtns.length > 1; }
  function restartTimer(){
    clearTimeout(timer); timer = null;
    if (!canRun()) return;
    timer = setTimeout(function(){ showAt(sIdx + 1); }, DELAY);
  }
  function buildThumbs(){
    thumbsBox.innerHTML = ''; thumbBtns = [];
    visible().forEach(function(fg, i){
      var im = $('.work-img img', fg);
      var b = doc.createElement('button');
      b.type = 'button'; b.className = 'thumb';
      b.setAttribute('aria-label', $('.cap-title', fg).textContent);
      var g = doc.createElement('img');
      g.src = im.getAttribute('data-th') || im.getAttribute('src'); g.alt = '';
      if (i > 7) g.loading = 'lazy';
      b.appendChild(g);
      b.addEventListener('click', function(){ showAt(i); });
      thumbsBox.appendChild(b); thumbBtns.push(b);
    });
  }
  function showAt(i, instant){
    var list = visible(); if (!list.length) return;
    sIdx = (i + list.length) % list.length;
    var fg = list[sIdx], im = $('.work-img img', fg);
    var nxt = stageImgs[1 - front], prv = stageImgs[front];
    if (instant) stageImgs.forEach(function(m){ m.style.transition = 'none'; });
    nxt.src = im.getAttribute('src'); nxt.alt = im.alt;
    nxt.classList.add('on'); prv.classList.remove('on');
    if (instant){ void nxt.offsetWidth; stageImgs.forEach(function(m){ m.style.transition = ''; }); }
    front = 1 - front;
    thumbBtns.forEach(function(b, k){
      if (k === sIdx) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
    });
    var tb = thumbBtns[sIdx];
    if (tb) thumbsBox.scrollTo({ left: tb.offsetLeft - (thumbsBox.clientWidth - tb.offsetWidth) / 2, behavior: (instant || reduce) ? 'auto' : 'smooth' });
    capBox.innerHTML = '';
    capBox.appendChild($('figcaption', fg).cloneNode(true));
    cnt.textContent = (sIdx + 1) + ' / ' + list.length;
    applyLang();
    var after = list[(sIdx + 1) % list.length];
    new Image().src = $('.work-img img', after).getAttribute('src');
    restartTimer();
  }
  function resetShow(){ buildThumbs(); showAt(0, true); }
  $('#show-prev').addEventListener('click', function(){ showAt(sIdx - 1); });
  $('#show-next').addEventListener('click', function(){ showAt(sIdx + 1); });
  pauseBtn.addEventListener('click', function(){ playing = !playing; setPauseLabel(); restartTimer(); });
  $('#show-stage').addEventListener('click', function(){ openLb(visible()[sIdx]); });
  var sx = null;
  $('#show-stage').addEventListener('touchstart', function(e){ sx = e.touches[0].clientX; }, { passive: true });
  $('#show-stage').addEventListener('touchend', function(e){
    if (sx === null) return;
    var d = e.changedTouches[0].clientX - sx;
    if (Math.abs(d) > 50) showAt(sIdx + (d < 0 ? 1 : -1));
    sx = null;
  });
  $('#show').addEventListener('mouseenter', function(){ hovering = true; restartTimer(); });
  $('#show').addEventListener('mouseleave', function(){ hovering = false; restartTimer(); });
  doc.addEventListener('visibilitychange', restartTimer);
  if ('IntersectionObserver' in window){
    new IntersectionObserver(function(e){ inView = e[0].isIntersecting; restartTimer(); }, { threshold: 0.2 }).observe($('#show'));
  }

  /* ----- mode d'affichage : diaporama / grille ----- */
  var viewBtns = $$('.views button');
  function setView(v){
    viewBtns.forEach(function(b){ b.setAttribute('aria-pressed', String(b.getAttribute('data-view') === v)); });
    $('#show').hidden = (v === 'grid');
    $('#grid').hidden = (v !== 'grid');
    if (v !== 'grid') showAt(sIdx, true);
    else popGrid();
  }
  viewBtns.forEach(function(b){ b.addEventListener('click', function(){ setView(b.getAttribute('data-view')); }); });

  showReady = true;
  setPauseLabel();
  resetShow();
  })();
})();
/* ===== Couche dynamique : héros, menu, apparitions, ligne dorée, contenus, formulaires ===== */
(function(){
  var doc = document;
  function $(s, r){ return (r || doc).querySelector(s); }
  function $$(s, r){ return Array.prototype.slice.call((r || doc).querySelectorAll(s)); }
  function L(){ return doc.documentElement.lang === 'en' ? 'en' : 'fr'; }
  function t(o){ if (o == null) return ''; if (typeof o === 'string') return o; return o[L()] || o.fr || ''; }
  function esc(x){ return String(x == null ? '' : x).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var hooks = window.CM_langHooks = window.CM_langHooks || [];

  /* ----- héros : fondu enchaîné entre quelques œuvres ----- */
  var slides = $$('.hero-slide'), hIdx = 0, hTimer = null, heroVisible = true, cap = $('#hero-cap');
  function loadSlide(sl){ $$('[data-src]', sl).forEach(function(im){ im.src = im.getAttribute('data-src'); im.removeAttribute('data-src'); }); }
  function heroCap(sl){
    var y = sl.getAttribute('data-year');
    cap.innerHTML = '<em>' + esc(sl.getAttribute('data-title')) + '</em>' + (y ? ', ' + esc(y) : '');
  }
  function heroNext(){
    var cur = slides[hIdx]; hIdx = (hIdx + 1) % slides.length;
    var nx = slides[hIdx]; loadSlide(nx);
    var im = $('.hero-art img', nx);
    function go(){ cur.classList.remove('on'); nx.classList.add('on'); heroCap(nx); syncDots(); loadSlide(slides[(hIdx + 1) % slides.length]); heroPlay(); }
    if (im.complete && im.naturalWidth) go(); else { im.addEventListener('load', go, { once: true }); im.addEventListener('error', go, { once: true }); }
  }
  function heroPlay(){
    clearTimeout(hTimer);
    if (reduce || !heroVisible || doc.hidden || slides.length < 2) return;
    hTimer = setTimeout(heroNext, 6500);
  }
  var dots = $('#hero-dots');
  function heroGo(k){
    if (k === hIdx) return;
    var cur = slides[hIdx]; hIdx = k; var nx = slides[k]; loadSlide(nx);
    cur.classList.remove('on'); nx.classList.add('on'); heroCap(nx); syncDots(); heroPlay();
  }
  function syncDots(){ if (dots) $$('button', dots).forEach(function(b, k){ b.setAttribute('aria-current', String(k === hIdx)); }); }
  if (dots && slides.length > 1){
    slides.forEach(function(sl, k){
      var b = doc.createElement('button'); b.type = 'button';
      b.setAttribute('aria-label', sl.getAttribute('data-title'));
      b.addEventListener('click', function(){ heroGo(k); });
      dots.appendChild(b);
    });
    syncDots();
  }
  if (slides.length){
    setTimeout(function(){ loadSlide(slides[1]); }, 1200);
    doc.addEventListener('visibilitychange', heroPlay);
    if ('IntersectionObserver' in window){
      new IntersectionObserver(function(e){ heroVisible = e[0].isIntersecting; heroPlay(); }, { threshold: 0.15 }).observe($('#hero'));
    }
    heroPlay();
  }

  /* ----- menu (mobile) ----- */
  var bar = $('#bar'), mb = $('#menu-btn');
  function setMenu(open){
    bar.classList.toggle('open', open);
    mb.setAttribute('aria-expanded', String(open));
    mb.textContent = open ? (L() === 'fr' ? 'Fermer' : 'Close') : 'Menu';
    doc.body.style.overflow = open ? 'hidden' : '';
  }
  mb.addEventListener('click', function(){ setMenu(!bar.classList.contains('open')); });
  $$('#main-nav a').forEach(function(a){ a.addEventListener('click', function(){ if (bar.classList.contains('open')) setMenu(false); }); });
  doc.addEventListener('keydown', function(e){ if (e.key === 'Escape' && bar.classList.contains('open')) setMenu(false); });
  hooks.push(function(){ mb.textContent = bar.classList.contains('open') ? (L() === 'fr' ? 'Fermer' : 'Close') : 'Menu'; });

  /* ----- page active dans le menu ----- */
  var pageName = doc.body.getAttribute('data-page');
  $$('#main-nav a').forEach(function(a){ if (a.getAttribute('data-page') === pageName){ a.classList.add('here'); a.setAttribute('aria-current', 'page'); } });

  /* ----- transition de sortie (navigateurs sans View Transitions) ----- */
  if (!('onpagereveal' in window) && !reduce){
    $$('a[href$=".html"], a[href="/"]').forEach(function(a){
      a.addEventListener('click', function(e){
        if (e.metaKey || e.ctrlKey || e.shiftKey || a.target === '_blank') return;
        e.preventDefault(); var href = a.getAttribute('href');
        doc.body.classList.add('leaving'); setTimeout(function(){ location.href = href; }, 260);
      });
    });
    window.addEventListener('pageshow', function(){ doc.body.classList.remove('leaving'); });
  }

  /* ----- apparitions au défilement ----- */
  var rvIO = null;
  function watch(els){
    if (!rvIO){ els.forEach(function(el){ el.classList.add('in'); }); return; }
    els.forEach(function(el){ rvIO.observe(el); });
  }
  if ('IntersectionObserver' in window && !reduce){
    rvIO = new IntersectionObserver(function(es){
      es.forEach(function(e){ if (e.isIntersecting){ e.target.classList.add('in'); rvIO.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  }
  watch($$('.rv'));

  /* ----- ligne dorée qui se dessine avec la lecture ----- */
  var path = $('#thread-path');
  if (path && path.getTotalLength){
    var len = path.getTotalLength();
    path.style.strokeDasharray = len;
    path.style.strokeDashoffset = len;
    var ticking = false;
    function drawThread(){
      ticking = false;
      var h = doc.documentElement.scrollHeight - window.innerHeight;
      var p = h > 0 ? Math.min(1, Math.max(0, window.scrollY / h)) : 0;
      path.style.strokeDashoffset = reduce ? 0 : len * (1 - p);
    }
    window.addEventListener('scroll', function(){ if (!ticking){ ticking = true; requestAnimationFrame(drawThread); } }, { passive: true });
    window.addEventListener('resize', drawThread);
    drawThread();
  }

  /* ----- bloc infolettre : lignes d'or ----- */
  var letter = $('#newsletter');
  $$('.letter-art path').forEach(function(p){ if (p.getTotalLength) p.style.setProperty('--len', Math.ceil(p.getTotalLength())); });
  if (letter){
    if ('IntersectionObserver' in window){
      var lIO = new IntersectionObserver(function(e){ if (e[0].isIntersecting){ letter.classList.add('in'); lIO.disconnect(); } }, { threshold: 0.25 });
      lIO.observe(letter);
    } else letter.classList.add('in');
  }

  /* ----- dates ----- */
  function parseD(s){ if (!s) return null; var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +(p[2] || 1)); }
  function fmt(s){
    var d = parseD(s); if (!d) return '';
    try { return new Intl.DateTimeFormat(L() === 'fr' ? 'fr-CA' : 'en-CA', { day: 'numeric', month: 'long', year: 'numeric' }).format(d); }
    catch(e){ return s; }
  }
  function today(){ var n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); }

  /* ----- expositions ----- */
  var expos = null, news = null;
  function status(x){
    var now = today();
    if (x.debut){
      var deb = parseD(x.debut);
      var fin = x.fin ? parseD(x.fin) : new Date(deb.getFullYear(), deb.getMonth(), deb.getDate() + 60);
      if (fin < now) return 'past';
      return deb > now ? 'soon' : 'now';
    }
    return (x.annee && x.annee >= now.getFullYear() && x.statut !== 'passee') ? 'now' : 'past';
  }
  function place(x){ return [x.lieu, t(x.ville)].filter(Boolean).join(', '); }
  function when(x){
    if (x.debut && x.fin) return x.fin === x.debut ? fmt(x.debut) : fmt(x.debut) + ' – ' + fmt(x.fin);
    if (x.debut) return (status(x) === 'soon' ? (L() === 'fr' ? 'À partir du ' : 'From ') : (L() === 'fr' ? 'Depuis le ' : 'Since ')) + fmt(x.debut);
    return x.annee ? String(x.annee) : '';
  }
  function year(x){ return x.debut ? x.debut.slice(0, 4) : (x.annee ? String(x.annee) : ''); }
  function renderTeaser(){
    var el = $('#hero-teaser'); if (!el || !expos || !expos.length) return;
    var now = expos.filter(function(x){ return status(x) !== 'past'; });
    var x = now[0] || expos.filter(function(x){ return x.debut; }).sort(function(a, b){ return b.debut.localeCompare(a.debut); })[0];
    if (!x) return;
    var st = status(x);
    var lab = st === 'soon' ? (L() === 'fr' ? 'À venir' : 'Upcoming') : st === 'now' ? (L() === 'fr' ? 'En ce moment' : 'Now on view') : (L() === 'fr' ? 'Dernière exposition' : 'Latest exhibition');
    el.innerHTML = '<b>' + lab + '</b><em>' + esc(x.titre) + '</em> — ' + esc(when(x)) + ' →';
  }
  function gallery(x){
    if (!x.galerie || !x.galerie.length) return '';
    return '<div class="expo-gal rv"><h4>' + (L() === 'fr' ? 'Vues du vernissage' : 'Opening night') + '</h4><div class="expo-gal-grid">' +
      x.galerie.map(function(g){ return '<a href="' + esc(g.image) + '" target="_blank" rel="noopener"><img src="' + esc(g.vignette || g.image) + '" alt="' + esc(t(g.alt)) + '" loading="lazy"></a>'; }).join('') +
      '</div></div>';
  }
  function renderExpos(){
    if (!expos) return;
    var now = expos.filter(function(x){ return status(x) !== 'past'; });
    var past = expos.filter(function(x){ return status(x) === 'past'; })
      .sort(function(a, b){ return (year(b) + (b.debut || '')).localeCompare(year(a) + (a.debut || '')); });
    renderTeaser(); renderCV();
    var boxNow = $('#expo-now'), boxPast = $('#expo-past');
    if (!boxNow) return;
    var featured = now.length ? now : past.slice(0, 1);
    var note = now.length ? '' : '<p class="empty">' + (L() === 'fr' ? 'Prochaines expositions annoncées bientôt — inscrivez-vous à l’infolettre pour être prévenu.' : 'Upcoming exhibitions announced soon — join the newsletter to be the first to know.') + '</p>';
    boxNow.innerHTML = featured.map(function(x, i){
      var st = status(x);
      var badge = st === 'soon' ? (L() === 'fr' ? 'À venir' : 'Upcoming') : st === 'now' ? (L() === 'fr' ? 'En cours' : 'On view') : (L() === 'fr' ? 'Dernière exposition' : 'Latest exhibition');
      var img = x.image ? '<a class="expo-img" href="' + esc(x.lien || x.image) + '"' + (x.lien && /^https?:/.test(x.lien) ? ' target="_blank" rel="noopener"' : '') + '><img src="' + esc(x.image) + '" alt="' + esc(x.titre) + '" loading="lazy"></a>' : '';
      return '<article class="expo rv" style="--d:' + (i * 0.08) + 's">' + img +
        '<div><p class="expo-kind">' + esc(t(x.type)) + '</p><h3>' + esc(x.titre) + '</h3>' +
        '<p class="expo-meta"><strong>' + esc(place(x)) + '</strong><br>' + esc(when(x)) + (x.heures ? '<span class="hrs">' + esc(t(x.heures)) + '</span>' : '') + '</p>' +
        (x.texte ? '<p class="txt">' + esc(t(x.texte)) + '</p>' : '') +
        '<span class="expo-badge">' + badge + '</span></div></article>' + gallery(x);
    }).join('') + note;
    boxPast.innerHTML = past.map(function(x){
      return '<div class="expo-row rv"><span class="y">' + esc(year(x)) + '</span><span class="t">' + esc(x.titre) + '</span><span class="p">' + esc(t(x.type)) + ' · ' + esc(place(x)) + (x.debut ? ' · ' + esc(when(x)) : '') + '</span></div>';
    }).join('') || '<p class="empty" style="padding:1rem 0">—</p>';
    watch($$('.rv', boxNow).concat($$('.rv', boxPast)));
  }
  function renderCV(){
    var cv = $('#cv-expos');
    if (cv){
      var all = expos.slice().sort(function(a, b){ return (year(b) + (b.debut || '')).localeCompare(year(a) + (a.debut || '')); });
      cv.innerHTML = all.map(function(x){
        return '<div class="cv-row"><span class="cv-date">' + esc(year(x)) + '</span><span>' + esc(t(x.type)) + ' — ' + esc(x.titre) + ', ' + esc(t(x.ville)) + '</span></div>';
      }).join('');
    }
  }
  var tabs = $$('#exhibitions [role="tab"]');
  tabs.forEach(function(tb){
    tb.addEventListener('click', function(){
      tabs.forEach(function(o){
        var on = o === tb;
        o.setAttribute('aria-selected', String(on));
        doc.getElementById(o.getAttribute('aria-controls')).hidden = !on;
      });
      $$('.rv', doc.getElementById(tb.getAttribute('aria-controls'))).forEach(function(el){ el.classList.add('in'); });
    });
  });

  /* ----- actualités ----- */
  function renderNews(){
    var box = $('#news-list');
    if (!news || !box) return;
    var items = news.slice().sort(function(a, b){ return (b.date || '').localeCompare(a.date || ''); });
    box.innerHTML = items.map(function(n, i){
      var ext = n.lien && /^https?:/.test(n.lien);
      var tgt = ext ? ' target="_blank" rel="noopener"' : '';
      return '<article class="note rv" style="--d:' + (i % 3 * 0.1) + 's">' +
        (n.image ? (n.lien ? '<a class="note-img" href="' + esc(n.lien) + '"' + tgt + ' tabindex="-1" aria-hidden="true">' : '<div class="note-img">') + '<img src="' + esc(n.image) + '" alt="" loading="lazy">' + (n.lien ? '</a>' : '</div>') : '') +
        '<time datetime="' + esc(n.date) + '">' + esc(fmt(n.date)) + '</time>' +
        '<h3>' + esc(t(n.titre)) + '</h3><p>' + esc(t(n.texte)) + '</p>' +
        (n.lien ? '<a class="more" href="' + esc(n.lien) + '"' + tgt + '>' + esc(t(n.lien_texte) || (L() === 'fr' ? 'En savoir plus' : 'Read more')) + ' →</a>' : '') +
        '</article>';
    }).join('');
    watch($$('.rv', box));
  }

  function getJSON(url){ return fetch(url, { cache: 'no-cache' }).then(function(r){ if (!r.ok) throw new Error(r.status); return r.json(); }); }
  if ($('#expo-now') || $('#hero-teaser') || $('#cv-expos'))
    getJSON('data/expositions.json').then(function(d){ expos = d.expositions || []; renderExpos(); })
      .catch(function(){ var b = $('#expo-now'); if (b) b.innerHTML = '<p class="empty">—</p>'; });
  if ($('#news-list'))
    getJSON('data/actualites.json').then(function(d){ news = d.actualites || []; renderNews(); })
      .catch(function(){ $('#news-list').innerHTML = '<p class="empty">—</p>'; });
  /* ----- projets ----- */
  var projs = null;
  function renderProjects(){
    var box = $('#projects'); if (!box || !projs) return;
    box.innerHTML = projs.map(function(p, i){
      var ext = p.lien && /^https?:/.test(p.lien), tgt = ext ? ' target="_blank" rel="noopener"' : '';
      var img = p.image ? (p.lien ? '<a class="expo-img ' + esc(p.format || '') + '" href="' + esc(p.lien) + '"' + tgt + ' tabindex="-1" aria-hidden="true">' : '<div class="expo-img ' + esc(p.format || '') + '">') + '<img src="' + esc(p.image) + '" alt="' + esc(p.titre) + '" loading="lazy">' + (p.lien ? '</a>' : '</div>') : '';
      return '<article class="expo rv" style="--d:' + (i * 0.08) + 's">' + img +
        '<div><p class="expo-kind">' + esc(t(p.type)) + '</p><h3>' + esc(p.titre) + '</h3>' +
        (p.statut ? '<p class="expo-meta">' + esc(t(p.statut)) + '</p>' : '') +
        (p.texte ? '<p class="txt">' + esc(t(p.texte)) + '</p>' : '') +
        (p.lien ? '<a class="proj-link" href="' + esc(p.lien) + '"' + tgt + '>' + esc(t(p.lien_texte) || (L() === 'fr' ? 'En savoir plus' : 'Learn more')) + ' →</a>' : '') +
        '</div></article>';
    }).join('');
    watch($$('.rv', box));
  }
  if ($('#projects'))
    getJSON('data/projets.json').then(function(d){ projs = d.projets || []; renderProjects(); })
      .catch(function(){ var b = $('#projects'); if (b) b.closest('.proj-block').hidden = true; });
  hooks.push(function(){ renderExpos(); renderNews(); renderProjects(); });

  /* ----- formulaires (Netlify Forms) ----- */
  var MSG = {
    infolettre: { fr: 'Merci ! Vous êtes inscrit·e. À bientôt dans votre boîte courriel.', en: 'Thank you! You’re subscribed. See you soon in your inbox.' },
    contact: { fr: 'Merci, votre message est bien parti. Je vous réponds rapidement.', en: 'Thank you, your message has been sent. I’ll reply soon.' },
    err: { fr: 'L’envoi n’a pas fonctionné. Écrivez-moi directement à bonjour@cherifmama.com.', en: 'Sending failed. Please write to me directly at bonjour@cherifmama.com.' }
  };
  $$('#form-letter, #form-contact').forEach(function(f){
    f.addEventListener('submit', function(e){
      e.preventDefault();
      if (!f.checkValidity()){ f.reportValidity(); return; }
      var name = f.getAttribute('name'), btn = $('button[type="submit"]', f), msg = $('.msg', f);
      var lf = $('input[name="langue"]', f); if (lf) lf.value = L();
      btn.disabled = true; msg.className = 'msg'; msg.textContent = '…';
      var body = new URLSearchParams(new FormData(f)).toString();
      fetch('/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body })
        .then(function(r){
          if (!r.ok) throw new Error(r.status);
          f.reset(); msg.className = 'msg ok'; msg.textContent = MSG[name][L()];
        })
        .catch(function(){ msg.className = 'msg err'; msg.textContent = MSG.err[L()]; })
        .then(function(){ btn.disabled = false; });
    });
  });
})();
