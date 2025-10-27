(() => {
  'use strict';

  /* =============== Utils =============== */
  const qs = (sel, root = document) => root.querySelector(sel);
  const hasBS = !!(window.bootstrap && window.bootstrap.Collapse);
  const pushDL = (payload) => {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push(payload);
  };

  /* =============== Form (HTML + bind) =============== */
  function getSbbFormHTML(id, { keepOtherLast = true } = {}) {
      const name = `${id}-source`;
   
      // Base options
      const opts = [
        ['reseaux','Réseaux sociaux'],
        ['moteurs','Moteurs de recherche'],
        ['presse','Presse'],
        ['tv','Télévision'],
        ['radio','Radio'],
        ['emails','Newsletters'],
        ['autre','Autre']
      ];
   
      // Split "autre" out if we want it last
      let pool = opts;
      let autre = null;
      if (keepOtherLast) {
        pool = [];
        for (const o of opts) {
          if (o[0] === 'autre') autre = o; else pool.push(o);
        }
      }
   
      // Fisher–Yates shuffle (cryptographically seeded when available)
      const shuffle = (arr) => {
        const a = arr.slice();
        // Try to use crypto for better randomness; fallback to Math.random
        const rand = (max) => {
          if (window.crypto && window.crypto.getRandomValues) {
            const u = new Uint32Array(1);
            window.crypto.getRandomValues(u);
            return u[0] / 0x100000000 * (max + 1); // [0, max+1)
          }
          return Math.random() * (max + 1);
        };
        for (let i = a.length - 1; i > 0; i--) {
          const j = Math.floor(rand(i)); // 0..i
          [a[i], a[j]] = [a[j], a[i]];
        }
        return a;
      };
   
      let randomized = shuffle(pool);
      if (autre) randomized.push(autre);
      if (!keepOtherLast) randomized = shuffle(opts);
   
      const radios = randomized.map(([val, label], idx) => {
        // (Optional) unique id for better a11y
        const inputId = `${name}-${val}-${idx}`;
        return `
          <label class="d-flex align-items-start gap-3 py-1" for="${inputId}">
            <input class="form-check-input mt-1" id="${inputId}" type="radio" name="${name}" value="${val}">
            <span class="form-check-label">${label}</span>
          </label>
        `;
      }).join('');
   
      return `
        <form id="${id}-form" class="vstack gap-3" novalidate>
          <div class="vstack gap-2 pt-2">${radios}</div>
   
          <div id="${id}-autre-wrap" class="d-none">
            <input type="text" class="form-control form-control-sm" id="${id}-autre"
                   name="${name}-autre" maxlength="200" placeholder="Votre réponse">
          </div>
   
          <div id="${id}-error" class="mt-2 small text-warning d-none" role="status" aria-live="polite">
            Veuillez sélectionner une option.
          </div>
   
          <button type="submit" class="btn btn-light text-dark align-self-start mt-2 px-3">
            Envoyer
          </button>
        </form>
      `;
    }


  function bindSbbForm(id, { closeOnSubmit = true } = {}) {
    const wrap = document.getElementById(`${id}-wrap`);
    if (!wrap) return;

    const form       = qs(`#${id}-form`, wrap);
    const autreWrap  = qs(`#${id}-autre-wrap`, wrap);
    const autreInput = qs(`#${id}-autre`, wrap);
    const errorBox   = qs(`#${id}-error`, wrap);
    const bodyEl     = document.getElementById(`${id}-body`);
    const headerBtn  = qs('.sbb-toggle', wrap);
    const inner      = qs('.sbb-inner', wrap);
    const radiosName = `${id}-source`;

    if (!form) return;

    wrap.addEventListener('change', (e) => {
      const t = e.target;
      if (t && t.name === radiosName) {
        const isAutre = t.value === 'autre';
        autreWrap?.classList.toggle('d-none', !isAutre);
        if (!isAutre && autreInput) autreInput.value = '';
        errorBox?.classList.add('d-none');
      }
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const chosen = form.querySelector(`input[name="${radiosName}"]:checked`);
      if (!chosen) {
        errorBox?.classList.remove('d-none');
        return;
      }
      errorBox?.classList.add('d-none');

      const value = chosen.value;
      const otherText = (value === 'autre' && autreInput) ? autreInput.value.trim() : '';

      // GTM
      pushDL({ event: 'sbb_form_submit', sbb: { id, source: value, other: otherText || undefined } });

      if (!closeOnSubmit) return;

      // === NEW: show "Merci", then fade out and remove everything ===
      // 1) Replace body with thank-you and ensure it's visible
      if (bodyEl) {
        const thanks = document.createElement('div');
        thanks.className = 'p-3';
        thanks.innerHTML = '<strong>Merci !</strong> Votre réponse a été envoyée.';
        bodyEl.innerHTML = '';
        bodyEl.appendChild(thanks);

        if (hasBS) {
          const inst = window.bootstrap.Collapse.getOrCreateInstance(bodyEl, { toggle: false });
          inst.show();
        } else {
          bodyEl.classList.add('show');
          bodyEl.style.height = 'auto';
        }
        headerBtn?.setAttribute('aria-expanded', 'true');
      }

      // 2) After a short pause, fade the banner
      if (inner) {
        inner.style.willChange = 'opacity, transform';
        inner.style.transition = 'opacity .4s ease, transform .4s ease';
        setTimeout(() => {
          inner.style.opacity = '0';
          inner.style.transform = 'translateY(16px)';
        }, 900);
      }

      // 3) Remove the whole wrapper from the DOM shortly after
      setTimeout(() => {
        wrap.remove();
        document.body.classList.remove('sbb-has-padding');
      }, 1400);
    });
  }

  /* =============== StickyBottomBanner =============== */
  const StickyBottomBanner = {
    _cssId: 'sbb-styles',
    _defaults: {
      id: 'sbb',
      title: 'Titre',
      bodyHTML: '',
      zIndex: 1040,
      startOpen: false,
      autoOpenDelay: 0,
      rememberStateKey: '',
      addBodyPadding: true,
      maxWidth: 1000
    },
    _injectCSS(z) {
      if (document.getElementById(this._cssId)) return;
      const css = `
.sbb-sticky{position:fixed;left:0;right:0;bottom:0;z-index:${z};pointer-events:none}
.sbb-inner{pointer-events:auto;margin:0 auto;background:linear-gradient(294deg, #020112 0%, #07052c 100%) !important;border-top-left-radius:.75rem;border-top-right-radius:.75rem;box-shadow:0 -8px 24px rgba(0,0,0,.15);padding-bottom:max(env(safe-area-inset-bottom),0)}
.sbb-inner,.sbb-inner *{color:#fff}
.sbb-header{cursor:pointer;user-select:none;width:100%;background:transparent;border:0}
.sbb-inner .border-top{border-top:1px solid rgba(255,255,255,.2)!important}
.sbb-icons{display:flex;align-items:center;justify-content:center;width:24px}
.sbb-chevron{width:20px;height:20px}
.sbb-chevron-down{display:none}
.sbb-collapse{overflow:hidden;transition:height .25s ease;height:0}
.sbb-collapse.show{height:auto}
body.sbb-has-padding{padding-bottom:56px}

/* Animation bob sur chevron up uniquement quand fermé */
@keyframes sbb-bob{0%{transform:translateY(3px);opacity:.6}50%{transform:translateY(-3px);opacity:1}100%{transform:translateY(3px);opacity:.6}}
.sbb-toggle[aria-expanded="false"] .sbb-chevron-up{display:block;animation:sbb-bob 1.2s ease-in-out infinite}
.sbb-toggle[aria-expanded="false"] .sbb-chevron-down{display:none}
.sbb-toggle[aria-expanded="true"] .sbb-chevron-up{display:none;animation:none}
.sbb-toggle[aria-expanded="true"] .sbb-chevron-down{display:block}
      `;
      const style = document.createElement('style');
      style.id = this._cssId;
      style.textContent = css;
      document.head.appendChild(style);
    },
    init(opts = {}) {
      const o = { ...this._defaults, ...opts };

      // restore state
      if (o.rememberStateKey) {
        const saved = localStorage.getItem(o.rememberStateKey);
        if (saved === 'open')  o.startOpen = true;
        if (saved === 'closed') o.startOpen = false;
      }

      this._injectCSS(o.zIndex);

      // Shell
      const wrap = document.createElement('div');
      wrap.className = 'sbb-sticky container';
      wrap.id = `${o.id}-wrap`;
      wrap.style.zIndex = String(o.zIndex);
      wrap.setAttribute('aria-live', 'polite');

      const inner = document.createElement('div');
      inner.className = 'sbb-inner';
      if (o.maxWidth) inner.style.maxWidth = o.maxWidth + 'px';

      // Header
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sbb-header sbb-toggle d-flex align-items-center justify-content-between w-100 px-3 py-3';
      btn.setAttribute('aria-expanded', String(!!o.startOpen));
      btn.setAttribute('aria-controls', `${o.id}-body`);

      const left = document.createElement('div');
      left.className = 'd-flex align-items-center gap-2';
      const strong = document.createElement('strong');
      strong.className = 'me-2';
      strong.textContent = o.title;
      left.appendChild(strong);

      const icons = document.createElement('div');
      icons.className = 'sbb-icons';
      const chevronUp = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      chevronUp.setAttribute('viewBox','0 0 24 24');
      chevronUp.setAttribute('aria-hidden','true');
      chevronUp.classList.add('sbb-chevron','sbb-chevron-up');
      chevronUp.innerHTML = '<path fill="currentColor" d="M7.41 14.59 12 10l4.59 4.59L18 13.17 12 7.17 6 13.17z"/>';

      const chevronDown = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      chevronDown.setAttribute('viewBox','0 0 24 24');
      chevronDown.setAttribute('aria-hidden','true');
      chevronDown.classList.add('sbb-chevron','sbb-chevron-down');
      chevronDown.innerHTML = '<path fill="currentColor" d="M7.41 8.59 12 13l4.59-4.41L18 10.01 12 16 6 10.01z"/>';

      icons.appendChild(chevronUp);
      icons.appendChild(chevronDown);

      btn.appendChild(left);
      btn.appendChild(icons);

      // Body
      const body = document.createElement('div');
      body.id = `${o.id}-body`;
      body.className = hasBS ? 'collapse border-top' : 'sbb-collapse border-top';
      const pad = document.createElement('div');
      pad.className = 'p-3';
      pad.innerHTML = o.bodyHTML;
      body.appendChild(pad);

      // Mount
      inner.appendChild(btn);
      inner.appendChild(body);
      wrap.appendChild(inner);
      document.body.appendChild(wrap);
      if (o.addBodyPadding) document.body.classList.add('sbb-has-padding');

      // Interactions
      if (hasBS) {
        const inst = new window.bootstrap.Collapse(body, { toggle: false });
        if (o.startOpen) inst.show();

        btn.addEventListener('click', () => {
          body.classList.contains('show') ? inst.hide() : inst.show();
        });

        body.addEventListener('shown.bs.collapse', () => {
          btn.setAttribute('aria-expanded', 'true');
          if (o.rememberStateKey) localStorage.setItem(o.rememberStateKey, 'open');
        });
        body.addEventListener('hidden.bs.collapse', () => {
          btn.setAttribute('aria-expanded', 'false');
          if (o.rememberStateKey) localStorage.setItem(o.rememberStateKey, 'closed');
        });

        if (o.autoOpenDelay > 0 && !o.startOpen) setTimeout(() => inst.show(), o.autoOpenDelay);

        document.addEventListener('keydown', (e) => {
          if (e.key === 'Escape' && body.classList.contains('show')) inst.hide();
        });

      } else {
        const setOpen = (open) => {
          if (open) {
            body.style.height = '0px';
            body.classList.add('show');
            const h = body.scrollHeight;
            body.style.height = h + 'px';
            const after = () => { body.style.height = 'auto'; body.removeEventListener('transitionend', after); };
            body.addEventListener('transitionend', after, { once: true });
            btn.setAttribute('aria-expanded','true');
            if (o.rememberStateKey) localStorage.setItem(o.rememberStateKey,'open');
          } else {
            body.style.height = body.scrollHeight + 'px';
            requestAnimationFrame(() => {
              body.style.height = '0px';
              const after = () => { body.classList.remove('show'); body.removeEventListener('transitionend', after); };
              body.addEventListener('transitionend', after, { once: true });
            });
            btn.setAttribute('aria-expanded','false');
            if (o.rememberStateKey) localStorage.setItem(o.rememberStateKey,'closed');
          }
        };

        if (o.startOpen) {
          body.classList.add('show');
          body.style.height = 'auto';
          btn.setAttribute('aria-expanded','true');
        }

        btn.addEventListener('click', () => {
          const isOpen = body.classList.contains('show') && body.style.height !== '0px';
          setOpen(!isOpen);
        });

        if (o.autoOpenDelay > 0 && !o.startOpen) setTimeout(() => setOpen(true), o.autoOpenDelay);

        document.addEventListener('keydown', (e) => {
          if (e.key === 'Escape' && body.classList.contains('show')) setOpen(false);
        });
      }

      return { wrap, body, button: btn };
    }
  };

  // Expose minimal API
  window.StickyBottomBanner = StickyBottomBanner;
  window.getSbbFormHTML = getSbbFormHTML;
  window.bindSbbForm = bindSbbForm;

  /* =============== Boot =============== */
  StickyBottomBanner.init({
    id: 'form-source',
    title: 'Comment nous avez-vous connu ?',
    bodyHTML: getSbbFormHTML('form-source'),
    startOpen: false,
    rememberStateKey: 'sbb_state',
    addBodyPadding: false
  });
  bindSbbForm('form-source', { closeOnSubmit: true });
})();