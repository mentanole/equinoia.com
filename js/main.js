// App window demos: the hero search loop and the "How it works" steps.
// shortcut: 20 of the library's 44 references (Figma export limit); titles/tags hand-matched from the Filled frame
const refs = [
  [7,  'Liquid Glass Component', 'PNG', 'ui'],
  [1,  'PS5 Particle Animation', 'MP4', ''],
  [8,  'Motion inspiration - House', 'MP4', 'motion design'],
  [5,  'Homu Homu - Vision Pro OS', 'PNG', 'ui'],
  [19, 'Motion inspiration - Key', 'MP4', 'motion design'],
  [20, 'Destination Cards | Swipe', 'MP4', ''],
  [3,  'Rowenta hair dryer - Yan Batsman', 'GIF', ''],
  [16, 'Tennis Court Reservation App', 'JPG', 'ui'],
  [11, 'Pin on Motion Design', 'GIF', ''],
  [13, 'Motion inspiration - Mustang', 'MP4', 'motion design'],
  [18, 'Glass Capsule Reveal', 'JPG', ''],
  [10, 'VPN widget', 'PNG', ''],
  [2,  'Design Language: Tone', 'JPG', 'ui'],
  [17, 'Interface Motion Design for SaaS', 'MP4', 'motion design'],
  [4,  'Motion inspiration - Keyboard', 'MP4', 'motion design'],
  [9,  'Pin on Motion Design', 'MP4', ''],
  [6,  'Motion inspiration - Electric', 'MP4', 'motion design'],
  [12, 'Sugar cubes study', 'JPG', '3d'],
  [14, 'Brainstorming app concept', 'MP4', 'ui'],
  [15, 'Motion inspiration - Record', 'MP4', 'motion design'],
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const cardHtml = ([img, title, type, tag]) => `
  <figure class="p-card" data-search="${(title + ' #' + tag).toLowerCase()}">
    <div class="p-media"><img src="assets/refs/${img}.jpg" alt="" loading="lazy"><span class="p-badge">${type === 'MP4' ? '▶ ' : ''}${type}</span></div>
    <div class="p-title">${title}</div>${tag ? `<div class="p-tag">#${tag}</div>` : ''}
  </figure>`;

// wires one app window: grid + search box + "N found" status
const setupWindow = (root, list) => {
  const win = root.querySelector('.p-window');
  const grid = win.querySelector('.p-grid');
  grid.innerHTML = list.map(cardHtml).join('');
  const box = win.querySelector('.p-search');
  const text = win.querySelector('.p-search-text');
  const caret = win.querySelector('.p-caret');
  const status = win.querySelector('.p-status');
  // instant on purpose: filtering per keystroke is the thing being sold
  const filter = (q) => {
    let n = 0;
    [...grid.children].forEach((c) => { const hit = !q || c.dataset.search.includes(q); c.hidden = !hit; n += hit; });
    status.innerHTML = q ? `<b>${n} found</b> in 2,847 references · ${(0.018 + Math.random() * 0.02).toFixed(3)}s` : '';
    status.classList.toggle('is-visible', !!q);
  };
  const type = async (q, alive = () => true) => {
    box.classList.add('is-active');
    caret.hidden = false;
    for (const ch of q) {
      if (!alive()) return;
      text.textContent += ch;
      filter(text.textContent.toLowerCase());
      await sleep(90 + Math.random() * 70);
    }
  };
  const clear = () => {
    text.textContent = '';
    caret.hidden = true;
    box.classList.remove('is-active');
    filter('');
  };
  return { win, grid, type, clear };
};

// hero: endless search demo
const heroWindow = document.getElementById('heroWindow');
if (heroWindow) {
  const hero = setupWindow(heroWindow, refs);
  const runHero = async () => {
    const queries = ['glass', '#motion design', 'key'];
    await sleep(1600);
    for (let i = 0; ; i = (i + 1) % queries.length) {
      await hero.type(queries[i]);
      await sleep(2600);
      hero.clear();
      await sleep(1500);
    }
  };
  if (!reduceMotion) runHero();
}

// how it works: capture a new card -> tag another one #3d -> search "#3d" finds both
const howWindow = document.getElementById('howWindow');
if (howWindow) {
  const NEW_REF = refs.find((r) => r[0] === 12);
  const how = setupWindow(howWindow, refs.filter((r) => r !== NEW_REF));
  const toast = how.win.querySelector('.p-toast');
  const pop = how.win.querySelector('.p-tagpop');
  const popInput = pop.querySelector('.p-tagpop-input');
  const popItems = [...pop.querySelectorAll('li')];
  const keyCard = [...how.grid.children].find((c) => c.dataset.search.startsWith('motion inspiration - key '));
  const keyTag = keyCard.querySelector('.p-tag');
  let newCard = null;
  let run = 0;

  // every step starts from the state the previous steps would leave behind
  const setState = ({ captured, tagged }) => {
    how.clear();
    how.win.classList.remove('is-capture');
    toast.classList.remove('is-visible');
    pop.classList.remove('is-visible');
    keyCard.classList.remove('is-selected');
    if (captured && !newCard) {
      how.grid.insertAdjacentHTML('afterbegin', cardHtml(NEW_REF));
      newCard = how.grid.firstElementChild;
    } else if (!captured && newCard) {
      newCard.remove();
      newCard = null;
    }
    newCard?.classList.remove('is-new');
    keyTag.innerHTML = tagged ? '#motion design <b>#3d</b>' : '#motion design';
    keyCard.dataset.search = 'motion inspiration - key #motion design' + (tagged ? ' #3d' : '');
  };

  const steps = {
    capture: async (alive) => {
      setState({ captured: false, tagged: false });
      await sleep(250);
      if (!alive()) return;
      setState({ captured: true, tagged: false });
      newCard.classList.add('is-new');
      how.win.classList.add('is-capture');
      await sleep(1500);
      if (alive()) toast.classList.add('is-visible');
    },
    organize: async (alive) => {
      setState({ captured: true, tagged: false });
      keyCard.classList.add('is-selected');
      const w = how.win.getBoundingClientRect();
      const m = keyCard.querySelector('.p-media').getBoundingClientRect();
      pop.style.left = (m.right - w.left + 10) + 'px';
      pop.style.top = (m.top - w.top) + 'px';
      popInput.textContent = '';
      popItems.forEach((li) => li.classList.remove('is-hit'));
      await sleep(400);
      if (!alive()) return;
      pop.classList.add('is-visible');
      for (const ch of '#3d') {
        await sleep(260);
        if (!alive()) return;
        popInput.textContent += ch;
      }
      popItems[0].classList.add('is-hit');
      await sleep(700);
      if (!alive()) return;
      pop.classList.remove('is-visible');
      keyTag.innerHTML = '#motion design <b>#3d</b>';
      keyCard.dataset.search += ' #3d';
    },
    find: async (alive) => {
      setState({ captured: true, tagged: true });
      await sleep(350);
      if (alive()) await how.type('#3d', alive);
    },
  };

  // a newer step cancels whatever the previous one was still animating
  const play = (name) => {
    const id = ++run;
    steps[name](() => id === run);
  };

  const stepEls = [...document.querySelectorAll('.p-step')];
  if (reduceMotion) {
    setState({ captured: true, tagged: true });
    stepEls.forEach((el) => el.classList.add('is-active'));
  } else {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting || e.target.classList.contains('is-active')) return;
        stepEls.forEach((el) => el.classList.toggle('is-active', el === e.target));
        play(e.target.dataset.step);
      });
    }, { rootMargin: '-45% 0px -45% 0px' });
    stepEls.forEach((el) => io.observe(el));
  }
}

// Mobile menu toggle
const navToggle = document.getElementById('navToggle');
const mobileMenu = document.getElementById('mobileMenu');

navToggle.addEventListener('click', () => {
  const open = mobileMenu.classList.toggle('open');
  navToggle.setAttribute('aria-expanded', String(open));
});

mobileMenu.querySelectorAll('a').forEach(link => {
  link.addEventListener('click', () => {
    mobileMenu.classList.remove('open');
    navToggle.setAttribute('aria-expanded', 'false');
  });
});

// Footer year
const yearEl = document.getElementById('year');
if (yearEl) yearEl.textContent = new Date().getFullYear();

// Only one FAQ item open at a time
document.querySelectorAll('.faq-item').forEach(item => {
  item.addEventListener('toggle', () => {
    if (item.open) {
      document.querySelectorAll('.faq-item').forEach(other => {
        if (other !== item) other.open = false;
      });
    }
  });
});

// Direct installer download: take the latest version from updates/latest.json
// (the same manifest the in-app updater reads) and point the download links at
// Equinoia-Setup-<version>.exe from that release. The manifest's own url is the
// plain NSIS installer, meant only for the updater. If this fails, the links
// keep their href: the GitHub releases page
// or, for the header and hero buttons, the #download card. Those buttons also
// keep scrolling to the card on phones and Macs, which cannot run the installer.
const downloadLinks = document.querySelectorAll('[data-download]');
if (downloadLinks.length) {
  const RELEASE_PREFIX = 'https://github.com/mentanole/equinoia.com/releases/download/';
  fetch('updates/latest.json', { cache: 'no-cache' })
    .then((res) => (res.ok ? res.json() : Promise.reject(res.status)))
    .then((manifest) => {
      const version = manifest?.version;
      if (typeof version !== 'string' || !/^\d+(\.\d+)*$/.test(version)) return;
      const url = `${RELEASE_PREFIX}v${version}/Equinoia-Setup-${version}.exe`;
      const onWindows = navigator.userAgent.includes('Windows');
      downloadLinks.forEach((a) => {
        if (!onWindows && a.getAttribute('href') === '#download') return;
        a.href = url;
        if (a.dataset.downloadLabel) {
          a.textContent = `${a.dataset.downloadLabel} · v${version}`;
        }
      });
    })
    .catch(() => {});
}
