// Concept Fitness — Interactions, Architectural Motion, 3D Tilt, Goal Finder & Trial Flow

export const BUSINESS = Object.freeze({
  name: 'Concept Fitness',
  phoneDisplay: '98885 68831',
  phoneE164: '+919888568831',
  waDigits: '919888568831',
  address: '175-L, Post Office Rd, above PNB, Pritm Nagar',
  hours: 'Mon–Sat 6am–10:30pm',
  rating: 4.6,
  reviewCount: 74,
});

export const GOAL_RECOMMENDATIONS = Object.freeze({
  strength: {
    id: 'strength',
    goalLabel: 'Build strength',
    kicker: 'Best fit',
    title: 'Strength',
    description:
      'Focus on progressive free-weight and resistance sessions with hands-on trainers guiding your form, setup, and safe progression.',
    focus: {
      strength: { ratio: 0.9, label: 'Primary' },
      aerobics: { ratio: 0.3, label: 'Light' },
      yoga: { ratio: 0.45, label: 'Recovery' },
    },
    tip: 'Suggested pairing: add Yoga for hip and shoulder mobility between lifting days.',
  },
  stamina: {
    id: 'stamina',
    goalLabel: 'Boost stamina',
    kicker: 'Best fit',
    title: 'Aerobics',
    description:
      'Lead with high-energy aerobics sessions to build cardiovascular endurance, coordination, and consistent weekly momentum.',
    focus: {
      strength: { ratio: 0.42, label: 'Support' },
      aerobics: { ratio: 0.92, label: 'Primary' },
      yoga: { ratio: 0.36, label: 'Cooldown' },
    },
    tip: 'Suggested pairing: blend in basic Strength work to support joints and posture.',
  },
  flexibility: {
    id: 'flexibility',
    goalLabel: 'Mobility & calm',
    kicker: 'Best fit',
    title: 'Yoga',
    description:
      'Center your week around Yoga to open stiff joints, improve balance, and use calm breathwork to reset from long workdays.',
    focus: {
      strength: { ratio: 0.32, label: 'Light' },
      aerobics: { ratio: 0.28, label: 'Light' },
      yoga: { ratio: 0.94, label: 'Primary' },
    },
    tip: 'Suggested pairing: add light Strength training to lock in strength at your new range.',
  },
  balanced: {
    id: 'balanced',
    goalLabel: 'Balanced routine',
    kicker: 'Best fit',
    title: 'Strength + Aerobics + Yoga',
    description:
      'Combine all three offerings across the week—lifting for strength, aerobics for energy, and yoga to stay mobile and recover well.',
    focus: {
      strength: { ratio: 0.72, label: 'Core' },
      aerobics: { ratio: 0.68, label: 'Core' },
      yoga: { ratio: 0.65, label: 'Core' },
    },
    tip: 'Open Mon–Sat, 6am–10:30pm, so you can rotate morning and evening sessions easily.',
  },
});

// Pure logic helpers (exported for unit tests)
export function getGoalRecommendation(goalId) {
  return GOAL_RECOMMENDATIONS[goalId] || GOAL_RECOMMENDATIONS.strength;
}

export function buildTrialMessage({ name = '', goalId = 'strength', timeSlot = 'Morning (6am–10am)' } = {}) {
  const cleanName = String(name).trim();
  const goal = getGoalRecommendation(goalId);
  const greeting = cleanName ? `Hi Concept Fitness, I'm ${cleanName}.` : 'Hi Concept Fitness,';
  return `${greeting} I'd like to ask for a trial session. Goal: ${goal.goalLabel} (${goal.title}). Preferred time: ${timeSlot}.`;
}

export function buildWhatsAppUrl(message) {
  return `https://wa.me/${BUSINESS.waDigits}?text=${encodeURIComponent(String(message || ''))}`;
}

export function computeCardTilt(relX, relY, maxDeg = 8) {
  const x = Math.max(-0.5, Math.min(0.5, Number(relX) || 0));
  const y = Math.max(-0.5, Math.min(0.5, Number(relY) || 0));
  return {
    rotateX: Number((-y * 2 * maxDeg).toFixed(2)),
    rotateY: Number((x * 2 * maxDeg).toFixed(2)),
    glareX: Number(((x + 0.5) * 100).toFixed(1)),
    glareY: Number(((y + 0.5) * 100).toFixed(1)),
  };
}

export function computeHeroScrollProgress(scrollY, heroHeight) {
  const h = Math.max(1, Number(heroHeight) || 1);
  return Math.max(0, Math.min(1, (Number(scrollY) || 0) / (h * 0.85)));
}

export function computePageScrollProgress(scrollY, docHeight, viewportHeight) {
  const max = Math.max(1, (Number(docHeight) || 0) - (Number(viewportHeight) || 0));
  return Math.max(0, Math.min(1, (Number(scrollY) || 0) / max));
}

// ── Browser Initialization ─────────────────────────────────────
function initApp() {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const gsap = window.gsap;
  const ScrollTrigger = window.ScrollTrigger;

  if (gsap && ScrollTrigger) {
    gsap.registerPlugin(ScrollTrigger);
  }

  // 1. Mount Architectural 3D Hero Scene with Graceful Fallback
  const canvasWrap = document.getElementById('hero-canvas-wrap');
  const fallbackEl = document.getElementById('hero-fallback');
  const heroEl = document.getElementById('hero');
  const heroCopy = document.getElementById('hero-copy');
  const scrollFill = document.getElementById('hero-scroll-fill');
  const readProgressFill = document.getElementById('read-progress-fill');
  const topbar = document.getElementById('topbar');

  const showFallback = () => {
    if (fallbackEl) fallbackEl.hidden = false;
    if (canvasWrap) canvasWrap.hidden = true;
  };

  let heroScene = null;
  if (canvasWrap) {
    import('./scene.js')
      .then(({ initHeroScene }) => {
        heroScene = initHeroScene(canvasWrap, { onFallback: showFallback });
        if (!heroScene) showFallback();
        else updateScroll();
      })
      .catch(() => {
        showFallback();
      });
  }

  // 2. Scroll-linked progress rail, 3D disassembly & hero parallax drift
  const updateScroll = () => {
    const y = window.scrollY || window.pageYOffset || 0;
    if (topbar) topbar.classList.toggle('is-scrolled', y > 24);

    const heroH = heroEl ? heroEl.offsetHeight : window.innerHeight;
    const heroProgress = computeHeroScrollProgress(y, heroH);
    const pageProgress = computePageScrollProgress(
      y,
      document.documentElement.scrollHeight,
      window.innerHeight
    );

    if (heroScene) heroScene.setScrollProgress(heroProgress);
    if (scrollFill) scrollFill.style.transform = `scaleX(${Math.max(0.14, heroProgress).toFixed(3)})`;
    if (readProgressFill) readProgressFill.style.transform = `scaleX(${pageProgress.toFixed(4)})`;

    if (heroCopy && !prefersReducedMotion) {
      const driftY = Math.round(heroProgress * -42);
      const copyAlpha = Math.max(0, 1 - heroProgress * 1.18);
      heroCopy.style.transform = `translate3d(0, ${driftY}px, 0)`;
      heroCopy.style.opacity = copyAlpha.toFixed(3);
    }
  };

  let scrollTicking = false;
  window.addEventListener(
    'scroll',
    () => {
      if (scrollTicking) return;
      scrollTicking = true;
      window.requestAnimationFrame(() => {
        updateScroll();
        scrollTicking = false;
      });
    },
    { passive: true }
  );
  updateScroll();

  // 3. Architectural Line-Mask Hero Opening Choreography
  if (gsap && !prefersReducedMotion) {
    const tl = gsap.timeline({ defaults: { ease: 'power4.out' } });
    tl.from('.line-inner', {
      yPercent: 108,
      duration: 0.92,
      stagger: 0.1,
      clearProps: 'transform',
    }).from(
      '.hero-anim',
      {
        y: 18,
        opacity: 0,
        duration: 0.72,
        stagger: 0.08,
        clearProps: 'transform,opacity',
      },
      '-=0.58'
    );
  }

  // 4. SVG Line-Draw Helper for architectural card & map strokes
  const animateSvgDraws = (scope) => {
    if (prefersReducedMotion || !gsap) return;
    scope.querySelectorAll('.draw-line').forEach((el) => {
      try {
        const len = typeof el.getTotalLength === 'function' ? el.getTotalLength() : 0;
        if (len > 0 && len < 1400) {
          gsap.fromTo(
            el,
            { strokeDasharray: `${len}`, strokeDashoffset: len },
            { strokeDashoffset: 0, duration: 1.05, ease: 'power2.out' }
          );
        }
      } catch {
        // Ignore SVG shapes without getTotalLength
      }
    });
  };

  // 5. Scroll Reveals + 5-Segment Rating Count-Up + Weighted Index Parallax
  const reveals = document.querySelectorAll('.reveal');
  const ratingSegments = document.getElementById('rating-bar-fill');
  const ratingNumEl = document.getElementById('rating-counter');
  const reviewsNumEl = document.getElementById('reviews-counter');
  let ratingAnimated = false;

  const animateRatingStats = () => {
    if (ratingAnimated) return;
    ratingAnimated = true;
    if (ratingSegments) ratingSegments.classList.add('is-visible');

    if (prefersReducedMotion || !gsap) {
      if (ratingNumEl) ratingNumEl.textContent = BUSINESS.rating.toFixed(1);
      if (reviewsNumEl) reviewsNumEl.textContent = String(BUSINESS.reviewCount);
      return;
    }

    const counter = { r: 3.0, c: 0 };
    gsap.to(counter, {
      r: BUSINESS.rating,
      c: BUSINESS.reviewCount,
      duration: 1.15,
      ease: 'power2.out',
      onUpdate() {
        if (ratingNumEl) ratingNumEl.textContent = counter.r.toFixed(1);
        if (reviewsNumEl) reviewsNumEl.textContent = String(Math.round(counter.c));
      },
      onComplete() {
        if (ratingNumEl) ratingNumEl.textContent = BUSINESS.rating.toFixed(1);
        if (reviewsNumEl) reviewsNumEl.textContent = String(BUSINESS.reviewCount);
      },
    });
  };

  if (prefersReducedMotion) {
    reveals.forEach((el) => el.classList.add('is-revealed'));
    animateRatingStats();
  } else {
    document.documentElement.classList.add('motion-ready');
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const el = entry.target;
          el.classList.add('is-revealed');
          if (gsap) {
            gsap.to(el, {
              opacity: 1,
              y: 0,
              duration: 0.78,
              ease: 'power3.out',
              clearProps: 'transform',
            });
          }
          animateSvgDraws(el);
          if (el.classList.contains('why-rating-block')) animateRatingStats();
          observer.unobserve(el);
        });
      },
      { threshold: 0.14, rootMargin: '0px 0px -24px 0px' }
    );
    reveals.forEach((el) => observer.observe(el));

    window.setTimeout(() => {
      reveals.forEach((el) => {
        if (el.getBoundingClientRect().top < window.innerHeight * 0.96) {
          el.classList.add('is-revealed');
          if (el.classList.contains('why-rating-block')) animateRatingStats();
        }
      });
    }, 320);

    // Subtle weighted parallax on pillar numerals (01–04)
    if (gsap && ScrollTrigger) {
      document.querySelectorAll('[data-parallax-num]').forEach((num) => {
        gsap.fromTo(
          num,
          { y: 14 },
          {
            y: -12,
            ease: 'none',
            scrollTrigger: {
              trigger: num.closest('.pillar-row') || num,
              start: 'top bottom',
              end: 'bottom top',
              scrub: 0.6,
            },
          }
        );
      });
    }
  }

  // 6. Tactile Magnetic Pull on Primary CTAs (desktop pointer only)
  if (!prefersReducedMotion && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    document.querySelectorAll('[data-magnetic]').forEach((btn) => {
      btn.addEventListener('pointermove', (e) => {
        const rect = btn.getBoundingClientRect();
        const dx = (e.clientX - (rect.left + rect.width / 2)) * 0.12;
        const dy = (e.clientY - (rect.top + rect.height / 2)) * 0.18;
        btn.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
      });
      btn.addEventListener('pointerleave', () => {
        btn.style.transform = '';
      });
    });
  }

  // 7. Architectural 3D Tilt Cards with Multi-Layer Depth
  const tiltCards = document.querySelectorAll('[data-tilt]');
  if (!prefersReducedMotion) {
    tiltCards.forEach((card) => {
      const applyTilt = (clientX, clientY) => {
        const rect = card.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const relX = (clientX - rect.left) / rect.width - 0.5;
        const relY = (clientY - rect.top) / rect.height - 0.5;
        const { rotateX, rotateY, glareX, glareY } = computeCardTilt(relX, relY, 8);
        card.classList.add('is-tilting');
        card.style.transform = `perspective(1000px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateZ(8px)`;
        card.style.setProperty('--gx', `${glareX}%`);
        card.style.setProperty('--gy', `${glareY}%`);
      };

      const resetTilt = () => {
        card.classList.remove('is-tilting');
        card.style.transform = 'perspective(1000px) rotateX(0deg) rotateY(0deg)';
      };

      card.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'mouse' || e.buttons > 0) applyTilt(e.clientX, e.clientY);
      });
      card.addEventListener('pointerdown', (e) => applyTilt(e.clientX, e.clientY), { passive: true });
      card.addEventListener('pointerup', resetTilt, { passive: true });
      card.addEventListener('pointerleave', resetTilt, { passive: true });
      card.addEventListener('pointercancel', resetTilt, { passive: true });
    });
  }

  // 8. Signature Interactive Feature: Goal-to-Class Finder
  const goalTabs = Array.from(document.querySelectorAll('.goal-tab'));
  const goalPanel = document.getElementById('goal-panel');
  const goalKicker = document.getElementById('goal-kicker');
  const goalTitle = document.getElementById('goal-title');
  const goalDesc = document.getElementById('goal-desc');
  const goalTip = document.getElementById('goal-tip');
  const goalTrialBtn = document.getElementById('goal-trial-btn');
  const barStrength = document.getElementById('bar-strength');
  const barAerobics = document.getElementById('bar-aerobics');
  const barYoga = document.getElementById('bar-yoga');
  const lvlStrength = document.getElementById('lvl-strength');
  const lvlAerobics = document.getElementById('lvl-aerobics');
  const lvlYoga = document.getElementById('lvl-yoga');

  let activeGoalId = 'strength';

  function renderGoal(goalId, animate = true) {
    const rec = getGoalRecommendation(goalId);
    activeGoalId = rec.id;

    goalTabs.forEach((tab) => {
      const selected = tab.dataset.goal === rec.id;
      tab.classList.toggle('is-active', selected);
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
    });

    const applyValues = () => {
      if (goalPanel) goalPanel.setAttribute('aria-labelledby', `tab-${rec.id}`);
      if (goalKicker) goalKicker.textContent = rec.kicker;
      if (goalTitle) goalTitle.textContent = rec.title;
      if (goalDesc) goalDesc.textContent = rec.description;
      if (goalTip) goalTip.textContent = rec.tip;
      if (goalTrialBtn) goalTrialBtn.dataset.goalPreset = rec.id;

      if (barStrength) barStrength.style.transform = `scaleX(${rec.focus.strength.ratio})`;
      if (barAerobics) barAerobics.style.transform = `scaleX(${rec.focus.aerobics.ratio})`;
      if (barYoga) barYoga.style.transform = `scaleX(${rec.focus.yoga.ratio})`;

      if (lvlStrength) lvlStrength.textContent = rec.focus.strength.label;
      if (lvlAerobics) lvlAerobics.textContent = rec.focus.aerobics.label;
      if (lvlYoga) lvlYoga.textContent = rec.focus.yoga.label;
    };

    if (animate && gsap && !prefersReducedMotion && goalPanel) {
      const inner = goalPanel.querySelector('.goal-result-copy');
      if (inner) {
        gsap.fromTo(
          inner,
          { opacity: 0.25, y: 12 },
          { opacity: 1, y: 0, duration: 0.36, ease: 'power3.out', clearProps: 'transform' }
        );
      }
      applyValues();
    } else {
      applyValues();
    }
  }

  goalTabs.forEach((tab, idx) => {
    tab.addEventListener('click', () => renderGoal(tab.dataset.goal, true));
    tab.addEventListener('keydown', (e) => {
      let nextIdx = idx;
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') nextIdx = (idx + 1) % goalTabs.length;
      else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') nextIdx = (idx - 1 + goalTabs.length) % goalTabs.length;
      else return;
      e.preventDefault();
      goalTabs[nextIdx].focus();
      renderGoal(goalTabs[nextIdx].dataset.goal, true);
    });
  });

  renderGoal('strength', false);

  // 9. Trial Inquiry Modal ("Ask for a trial")
  const dialog = document.getElementById('trial-dialog');
  const form = document.getElementById('trial-form');
  const nameInput = document.getElementById('trial-name');
  const nameError = document.getElementById('trial-name-error');
  const previewEl = document.getElementById('trial-preview');
  const waLink = document.getElementById('trial-whatsapp-link');

  function updateTrialPreview() {
    if (!form || !previewEl || !waLink) return;
    const data = new FormData(form);
    const message = buildTrialMessage({
      name: data.get('name') || '',
      goalId: String(data.get('goal') || activeGoalId),
      timeSlot: String(data.get('time') || 'Morning (6am–10am)'),
    });
    previewEl.textContent = message;
    waLink.href = buildWhatsAppUrl(message);
  }

  function openTrialDialog(presetGoal) {
    if (!dialog) return;
    if (nameError) nameError.textContent = '';
    if (presetGoal && form) {
      const radio = form.querySelector(`input[name="goal"][value="${presetGoal}"]`);
      if (radio) radio.checked = true;
    }
    updateTrialPreview();
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');

    if (gsap && !prefersReducedMotion) {
      const sheet = dialog.querySelector('.dialog-sheet');
      if (sheet) {
        gsap.fromTo(
          sheet,
          { y: 20, opacity: 0, scale: 0.975 },
          { y: 0, opacity: 1, scale: 1, duration: 0.3, ease: 'power3.out', clearProps: 'transform' }
        );
      }
    }
  }

  function closeTrialDialog() {
    if (!dialog) return;
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
  }

  document.querySelectorAll('[data-action="open-trial"]').forEach((btn) => {
    btn.addEventListener('click', () => openTrialDialog(btn.dataset.goalPreset || activeGoalId));
  });
  document.querySelectorAll('[data-action="close-trial"]').forEach((btn) => {
    btn.addEventListener('click', closeTrialDialog);
  });
  if (dialog) {
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) closeTrialDialog();
    });
  }
  if (form) {
    form.addEventListener('input', () => {
      if (nameError) nameError.textContent = '';
      updateTrialPreview();
    });
    form.addEventListener('change', updateTrialPreview);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      updateTrialPreview();
    });
  }
  if (waLink) {
    waLink.addEventListener('click', (e) => {
      const rawName = nameInput ? nameInput.value.trim() : '';
      if (rawName.length > 0 && rawName.length < 2) {
        e.preventDefault();
        if (nameError) nameError.textContent = 'Please enter at least 2 characters, or leave blank.';
        nameInput?.focus();
        return;
      }
      updateTrialPreview();
      window.setTimeout(closeTrialDialog, 120);
    });
  }

  updateTrialPreview();
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp, { once: true });
  } else {
    initApp();
  }
}
