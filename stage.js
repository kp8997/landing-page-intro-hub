// The Relay stage: the film first, then one ticket at four moments. For a moment the camera starts close on what matters
// and pulls back to the whole screen. Without this file the film stays on show, with the browser's own controls.
document.querySelectorAll('.stage-panel').forEach(panel => {
  const tabs = [...panel.querySelectorAll('[role="tab"]')];
  const view = panel.querySelector('[role="tabpanel"]');
  const film = view.querySelector('video');
  const play = view.querySelector('.film-play');
  const screens = [...view.querySelectorAll('.stage-desk,.stage-phone')].map(screen => [...screen.querySelectorAll('img')]);
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let picked = 0;

  const showPoster = () => { film.controls = false; play.hidden = false; };
  showPoster();
  play.addEventListener('click', () => {
    play.hidden = true;
    film.controls = true;
    film.focus({ preventScroll: true });
    film.play().catch(() => {}); // a refused start leaves the browser's own play button
  });
  film.addEventListener('ended', () => {
    if (document.fullscreenElement === film) document.exitFullscreen();
    film.load(); // back to the still picture
    showPoster();
  });

  // Tab 0 is the film, so tab n shows picture n - 1.
  const swap = async (imgs, tab, fromFilm) => {
    const next = imgs[tab - 1], from = imgs.find(img => img.classList.contains('on'));
    const put = () => {
      imgs.forEach(img => { img.getAnimations().forEach(a => a.cancel()); img.classList.remove('was', 'on'); });
      next.classList.add('on');
    };
    // The desktop screen is not shown on a phone: nothing to download or move.
    if (!next.parentElement.offsetWidth) return put();
    next.loading = 'eager';
    if (fromFilm) return put(); // the whole window is moving already
    await next.decode().catch(() => {});
    if (picked !== tab) return;
    put();
    from.classList.add('was');
    const move = calm.matches
      ? next.animate({ opacity: [0, 1] }, 200)
      : next.animate([{ opacity: 0, transform: 'scale(1.45)' }, { opacity: 1, transform: 'scale(1.36)', offset: .22 }, { opacity: 1, transform: 'none' }],
        { duration: 800, easing: 'cubic-bezier(.3,.8,.3,1)' });
    move.onfinish = () => from.classList.remove('was');
  };

  const pick = to => {
    if (to === picked) return;
    const fromFilm = picked === 0;
    picked = to;
    tabs.forEach((tab, i) => { tab.setAttribute('aria-selected', i === to); tab.tabIndex = i === to ? 0 : -1; });
    view.setAttribute('aria-labelledby', tabs[to].id);
    panel.classList.toggle('app', to > 0);
    if (to === 0) return;
    film.pause();
    screens.forEach(imgs => swap(imgs, to, fromFilm));
  };

  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => pick(i));
    tab.addEventListener('keydown', e => {
      const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      const n = (to + tabs.length) % tabs.length;
      pick(n);
      tabs[n].focus();
    });
  });

  // The film slides into place once, when the stage comes into view.
  if (!calm.matches) {
    panel.classList.add('wait');
    new IntersectionObserver((entries, io) => {
      if (entries.some(e => e.isIntersecting)) { panel.classList.remove('wait'); io.disconnect(); }
    }, { rootMargin: '0px 0px -18%' }).observe(view);
  }
});
