/**
 * ServiceLink website install.
 * Inline fills a placeholder with the booking form.
 * Pop-up and floating open that form in a centered window.
 */
(function () {
  var LABEL = 'Book now';
  var BOUND = 'data-servicelink-bound';

  function scriptOrigin() {
    var nodes = document.querySelectorAll('script[src*="/embed.js"]');
    var node = nodes[nodes.length - 1];
    if (!node || !node.src) return 'https://myservicelink.app';
    try {
      return new URL(node.src).origin;
    } catch (_error) {
      return 'https://myservicelink.app';
    }
  }

  function safeSlug(value) {
    var slug = String(value || '')
      .trim()
      .toLowerCase();
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 40) return '';
    return slug;
  }

  function slugFromHref(href) {
    try {
      var url = new URL(href, window.location.href);
      var part = url.pathname.split('/').filter(Boolean)[0] || '';
      return safeSlug(decodeURIComponent(part));
    } catch (_error) {
      return '';
    }
  }

  var origin = scriptOrigin();
  var openSlug = '';
  var lastFocus = null;

  function frameUrl(slug, mode) {
    return (
      origin +
      '/' +
      encodeURIComponent(slug) +
      '/book/v2?embed=1&mode=' +
      encodeURIComponent(mode)
    );
  }

  function ensureModal() {
    var existing = document.getElementById('servicelink-embed-modal');
    if (existing) return existing;

    var root = document.createElement('div');
    root.id = 'servicelink-embed-modal';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', LABEL);
    root.style.cssText = [
      'position:fixed',
      'inset:0',
      'z-index:2147483646',
      'display:none',
      'align-items:center',
      'justify-content:center',
      'background:rgba(0,0,0,.6)',
      'padding:0',
    ].join(';');

    var panel = document.createElement('div');
    panel.style.cssText = [
      'display:flex',
      'flex-direction:column',
      'width:100%',
      'height:100%',
      'max-width:760px',
      'max-height:100%',
      'background:#0f0f0f',
      'color:#fff',
      'overflow:hidden',
    ].join(';');

    var header = document.createElement('div');
    header.style.cssText = [
      'display:flex',
      'align-items:center',
      'justify-content:flex-end',
      'height:56px',
      'padding:0 12px',
      'border-bottom:1px solid rgba(255,255,255,.08)',
      'flex:none',
    ].join(';');

    var close = document.createElement('button');
    close.type = 'button';
    close.setAttribute('aria-label', 'Close');
    close.textContent = '×';
    close.style.cssText = [
      'width:36px',
      'height:36px',
      'border:0',
      'border-radius:10px',
      'background:transparent',
      'color:#fff',
      'font-size:24px',
      'line-height:1',
      'cursor:pointer',
    ].join(';');
    close.addEventListener('click', closeModal);

    var frame = document.createElement('iframe');
    frame.title = LABEL;
    frame.style.cssText = 'flex:1;width:100%;border:0;background:#0f0f0f;';

    header.appendChild(close);
    panel.appendChild(header);
    panel.appendChild(frame);
    root.appendChild(panel);
    root.addEventListener('click', function (event) {
      if (event.target === root) closeModal();
    });
    document.body.appendChild(root);

    var desktop = window.matchMedia('(min-width: 640px)');
    var applyLayout = function () {
      if (desktop.matches) {
        root.style.padding = '24px';
        panel.style.height = 'min(90vh, 880px)';
        panel.style.borderRadius = '22px';
        panel.style.border = '1px solid rgba(255,255,255,.08)';
      } else {
        root.style.padding = '0';
        panel.style.height = '100%';
        panel.style.borderRadius = '0';
        panel.style.border = '0';
      }
    };
    applyLayout();
    if (desktop.addEventListener) {
      desktop.addEventListener('change', applyLayout);
    }

    return root;
  }

  function openModal(slug, mode) {
    if (!slug) return;
    var root = ensureModal();
    var frame = root.querySelector('iframe');
    if (!frame) return;
    var frameKey = slug + ':' + mode;
    if (openSlug !== frameKey) {
      frame.src = frameUrl(slug, mode);
      openSlug = frameKey;
    }
    lastFocus = document.activeElement;
    root.style.display = 'flex';
    document.body.style.overflow = 'hidden';
    var close = root.querySelector('button');
    if (close) close.focus();
  }

  function closeModal() {
    var root = document.getElementById('servicelink-embed-modal');
    if (!root || root.style.display === 'none') return;
    root.style.display = 'none';
    document.body.style.overflow = '';
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  document.addEventListener('keydown', function (event) {
    if (event.key !== 'Escape') return;
    closeModal();
  });

  function mountInline(node) {
    if (node.getAttribute(BOUND) === '1') return;
    var slug = safeSlug(node.getAttribute('data-servicelink-inline'));
    if (!slug) return;
    node.setAttribute(BOUND, '1');
    var frame = document.createElement('iframe');
    frame.title = LABEL;
    frame.src = frameUrl(slug, 'inline');
    frame.style.cssText =
      'width:100%;height:720px;border:0;border-radius:16px;background:#0f0f0f;display:block;';
    node.textContent = '';
    node.appendChild(frame);
  }

  function mountPopup(anchor) {
    if (anchor.getAttribute(BOUND) === '1') return;
    var slug = slugFromHref(anchor.getAttribute('href') || '');
    if (!slug) return;
    anchor.setAttribute(BOUND, '1');
    anchor.addEventListener('click', function (event) {
      event.preventDefault();
      openModal(slug, 'popup');
    });
  }

  function mountFloating(slug) {
    if (document.getElementById('servicelink-embed-float')) return;
    var button = document.createElement('button');
    button.id = 'servicelink-embed-float';
    button.type = 'button';
    button.textContent = LABEL;
    button.style.cssText = [
      'position:fixed',
      'right:20px',
      'bottom:20px',
      'z-index:2147483640',
      'border:0',
      'border-radius:999px',
      'background:#fff',
      'color:#111',
      'font:600 17px/1.2 -apple-system,BlinkMacSystemFont,sans-serif',
      'padding:18px 26px',
      'min-height:52px',
      'cursor:pointer',
      'box-shadow:0 8px 24px rgba(0,0,0,.18)',
    ].join(';');
    button.addEventListener('click', function () {
      openModal(slug, 'floating');
    });
    document.body.appendChild(button);
  }

  function mount() {
    var inlineNodes = document.querySelectorAll('[data-servicelink-inline]');
    for (var i = 0; i < inlineNodes.length; i += 1) {
      mountInline(inlineNodes[i]);
    }
    var popupNodes = document.querySelectorAll('a[data-servicelink-button]');
    for (var j = 0; j < popupNodes.length; j += 1) {
      mountPopup(popupNodes[j]);
    }
    var floatScripts = document.querySelectorAll(
      'script[data-servicelink-float]'
    );
    for (var k = 0; k < floatScripts.length; k += 1) {
      var slug = safeSlug(
        floatScripts[k].getAttribute('data-servicelink-float')
      );
      if (slug) mountFloating(slug);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }
})();
