(() => {
  const INSTAGRAM_URL = "https://www.instagram.com/p/DgVx0TRym9o/";
  const INSTAGRAM_EMBED = "https://www.instagram.com/p/DgVx0TRym9o/embed";

  const header = document.querySelector(".site-header");

  const setOffset = () => {
    if (!header) return;
    document.documentElement.style.setProperty(
      "--header-h",
      `${header.offsetHeight}px`
    );
  };

  setOffset();
  window.addEventListener("resize", setOffset);

  /* Hide header on scroll down, show on scroll up */
  if (header) {
    let lastY = window.scrollY;
    let ticking = false;

    const onScroll = () => {
      const y = window.scrollY;
      const delta = y - lastY;

      if (y <= 8) {
        header.classList.remove("is-hidden");
      } else if (delta > 6) {
        header.classList.add("is-hidden");
      } else if (delta < -6) {
        header.classList.remove("is-hidden");
      }

      lastY = y;
      ticking = false;
    };

    window.addEventListener(
      "scroll",
      () => {
        if (ticking) return;
        ticking = true;
        window.requestAnimationFrame(onScroll);
      },
      { passive: true }
    );
  }

  document.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener("click", (event) => {
      const id = link.getAttribute("href");
      if (!id || id === "#") return;
      const target = document.querySelector(id);
      if (!target) return;
      event.preventDefault();
      const top =
        target.getBoundingClientRect().top +
        window.scrollY -
        (header?.offsetHeight || 0) -
        8;
      window.scrollTo({ top, behavior: "smooth" });
      history.pushState(null, "", id);
    });
  });

  /* Instagram reel modal */

  const modal = document.querySelector("[data-reel-modal]");
  const modalBody = document.querySelector("[data-reel-body]");
  const openBtn = document.querySelector("[data-reel-open]");
  let lastFocus = null;
  let embedLoaded = false;

  const loadEmbed = () => {
    if (!modalBody || embedLoaded) return;
    embedLoaded = true;
    modalBody.innerHTML = `
      <iframe
        class="modal__iframe"
        src="${INSTAGRAM_EMBED}"
        title="BrandBeacon Instagram reel"
        loading="lazy"
        allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"
        allowfullscreen
      ></iframe>
    `;

    const iframe = modalBody.querySelector("iframe");
    const fallbackTimer = window.setTimeout(() => {
      if (!iframe || iframe.dataset.ready === "true") return;
      modalBody.innerHTML = `
        <div class="modal__error">
          <p>The Instagram embed could not load here.</p>
          <a class="btn btn--light" href="${INSTAGRAM_URL}" target="_blank" rel="noopener noreferrer">Watch on Instagram</a>
        </div>
      `;
    }, 8000);

    iframe?.addEventListener("load", () => {
      iframe.dataset.ready = "true";
      window.clearTimeout(fallbackTimer);
    });
  };

  const openModal = () => {
    if (!modal) return;
    lastFocus = document.activeElement;
    modal.hidden = false;
    document.body.classList.add("modal-open");
    loadEmbed();
    modal.querySelector("[data-reel-close]")?.focus();
  };

  const closeModal = () => {
    if (!modal) return;
    modal.hidden = true;
    document.body.classList.remove("modal-open");
    if (modalBody) {
      modalBody.innerHTML = `<div class="modal__loading">Loading Instagram reel…</div>`;
      embedLoaded = false;
    }
    if (lastFocus && typeof lastFocus.focus === "function") lastFocus.focus();
  };

  openBtn?.addEventListener("click", openModal);
  modal?.querySelectorAll("[data-reel-close]").forEach((el) => {
    el.addEventListener("click", closeModal);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && modal && !modal.hidden) closeModal();
  });

  /* Displays carousel */

  const escapeHtml = (value) =>
    String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");

  const formatLocation = (item) => {
    const label = (item.label || "").trim();
    const locality = (item.locality || "").trim();
    const city = (item.city || "").trim();
    const address = (item.address || "").trim();
    const place = label || [locality, city].filter(Boolean).join(", ") || "Bengaluru";
    if (address) return `${place}\n${address}`;
    if (label && city && !label.toLowerCase().includes(city.toLowerCase())) {
      return `${label}\n${city}`;
    }
    return place;
  };

  const carouselRoot = document.querySelector("[data-carousel]");
  const track = document.querySelector("[data-carousel-track]");
  const prevBtn = document.querySelector("[data-carousel-prev]");
  const nextBtn = document.querySelector("[data-carousel-next]");

  if (carouselRoot && track) {
    const state = {
      items: [],
      index: 0,
      perView: 1,
    };

    const getPerView = () => (window.matchMedia("(min-width: 900px)").matches ? 3 : 1);

    const maxIndex = () => Math.max(0, state.items.length - state.perView);

    const update = () => {
      state.perView = getPerView();
      state.index = Math.min(state.index, maxIndex());
      const slide = track.querySelector(".carousel__slide");
      const gap = 16;
      const slideWidth = slide ? slide.getBoundingClientRect().width : 0;
      const offset = state.index * (slideWidth + gap);
      track.style.transform = `translateX(-${offset}px)`;
      if (prevBtn) prevBtn.disabled = state.index <= 0 || state.items.length <= state.perView;
      if (nextBtn) nextBtn.disabled = state.index >= maxIndex() || state.items.length <= state.perView;
    };

    const render = () => {
      track.innerHTML = state.items
        .map((item, i) => {
          const caption = formatLocation(item);
          const [line1, line2] = caption.split("\n");
          return `
            <figure class="carousel__slide display-card" role="listitem">
              <img
                src="${escapeHtml(item.image)}"
                alt="${escapeHtml(item.alt || "BrandBeacon advertising stand")}"
                width="941"
                height="1672"
                loading="${i < 3 ? "eager" : "lazy"}"
                decoding="async"
              >
              <figcaption>
                <span class="display-card__place">${escapeHtml(line1)}</span>
                ${line2 ? `<span class="display-card__address">${escapeHtml(line2)}</span>` : ""}
              </figcaption>
            </figure>
          `;
        })
        .join("");

      const imgs = [...track.querySelectorAll("img")];
      let pending = imgs.length;
      const done = () => {
        pending -= 1;
        if (pending <= 0) update();
      };
      if (!imgs.length) update();
      imgs.forEach((img) => {
        if (img.complete) done();
        else {
          img.addEventListener("load", done, { once: true });
          img.addEventListener("error", done, { once: true });
        }
      });
      requestAnimationFrame(update);
    };

    prevBtn?.addEventListener("click", () => {
      state.index = Math.max(0, state.index - 1);
      update();
    });

    nextBtn?.addEventListener("click", () => {
      state.index = Math.min(maxIndex(), state.index + 1);
      update();
    });

    window.addEventListener("resize", () => {
      window.clearTimeout(window.__bbCarouselResize);
      window.__bbCarouselResize = window.setTimeout(update, 120);
    });

    fetch("/displays.json", { cache: "no-cache" })
      .then((res) => {
        if (!res.ok) throw new Error("Could not load displays.json");
        return res.json();
      })
      .then((data) => {
        state.items = Array.isArray(data.displays) ? data.displays : [];
        render();
      })
      .catch((err) => {
        console.error(err);
        track.innerHTML =
          `<p class="carousel__empty">Display photos could not be loaded.</p>`;
      });
  }
})();
