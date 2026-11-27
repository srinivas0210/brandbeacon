(() => {
  const PAGE_SIZE = 12;
  const WHATSAPP_NUMBER = "918088906651";
  const CATEGORY_LABELS = {
    kirana: "Kirana / general store",
    supermarket: "Supermarket",
    bakery: "Bakery",
    tea: "Tea shop",
    juice: "Juice shop",
    pharmacy: "Pharmacy",
  };

  const root = document.querySelector("[data-spots-root]");
  if (!root) return;

  const els = {
    area: root.querySelector("[data-spots-area]"),
    category: root.querySelector("[data-spots-category]"),
    search: root.querySelector("[data-spots-search]"),
    grid: root.querySelector("[data-spots-grid]"),
    status: root.querySelector("[data-spots-status]"),
    more: root.querySelector("[data-spots-more]"),
    count: root.querySelector("[data-spots-count]"),
    selectedBar: root.querySelector("[data-spots-selected-bar]"),
    selectedCount: root.querySelector("[data-spots-selected-count]"),
    requestSelected: root.querySelector("[data-spots-request-selected]"),
    clearSelected: root.querySelector("[data-spots-clear-selected]"),
    attribution: root.querySelector("[data-spots-attribution]"),
  };

  const state = {
    catalog: null,
    filtered: [],
    visible: 0,
    selected: new Map(),
    details: new Map(),
    mapsReady: false,
    mapsError: null,
  };

  const setStatus = (message) => {
    if (els.status) els.status.textContent = message || "";
  };

  const escapeHtml = (value) =>
    String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");

  const categoryLabel = (id) => CATEGORY_LABELS[id] || id;

  const mapsUrlForPlace = (placeId) =>
    `https://www.google.com/maps/place/?q=place_id:${encodeURIComponent(placeId)}`;

  const whatsappUrl = (lines) => {
    const text = lines.join("\n");
    return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
  };

  async function loadCatalog() {
    const res = await fetch("/spots.json", { cache: "no-cache" });
    if (!res.ok) throw new Error("Could not load spots catalog.");
    const data = await res.json();
    const seen = new Set();
    const spots = (data.spots || []).filter((spot) => {
      if (!spot?.placeId || seen.has(spot.placeId)) return false;
      seen.add(spot.placeId);
      return true;
    });
    state.catalog = { ...data, spots };
    populateFilters(data);
    applyFilters();
  }

  function populateFilters(data) {
    if (els.area) {
      const areas = data.areas || [
        ...new Set((data.spots || []).map((s) => s.area)),
      ];
      els.area.innerHTML =
        `<option value="">All areas</option>` +
        areas
          .map(
            (area) =>
              `<option value="${escapeHtml(area)}">${escapeHtml(area)}</option>`
          )
          .join("");
    }
    if (els.category) {
      const cats =
        data.categories ||
        Object.entries(CATEGORY_LABELS).map(([id, label]) => ({ id, label }));
      els.category.innerHTML =
        `<option value="">All categories</option>` +
        cats
          .map(
            (c) =>
              `<option value="${escapeHtml(c.id)}">${escapeHtml(c.label)}</option>`
          )
          .join("");
    }
  }

  function applyFilters() {
    if (!state.catalog) return;
    const area = els.area?.value || "";
    const category = els.category?.value || "";
    const q = (els.search?.value || "").trim().toLowerCase();

    state.filtered = state.catalog.spots.filter((spot) => {
      if (area && spot.area !== area) return false;
      if (category && spot.category !== category) return false;
      if (!q) return true;
      const detail = state.details.get(spot.placeId);
      const hay = [
        spot.area,
        categoryLabel(spot.category),
        detail?.name,
        detail?.address,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });

    state.visible = Math.min(PAGE_SIZE, state.filtered.length);
    renderGrid();
    updateCount();
  }

  function updateCount() {
    if (!els.count) return;
    const total = state.filtered.length;
    const shown = Math.min(state.visible, total);
    els.count.textContent = total
      ? `Showing ${shown} of ${total} potential spots`
      : "No spots match these filters";
    if (els.more) {
      els.more.hidden = state.visible >= total;
    }
  }

  function updateSelectedBar() {
    const n = state.selected.size;
    if (els.selectedBar) els.selectedBar.hidden = n === 0;
    if (els.selectedCount) {
      els.selectedCount.textContent =
        n === 1 ? "1 spot selected" : `${n} spots selected`;
    }
  }

  function cardSkeleton(spot) {
    const selected = state.selected.has(spot.placeId);
    return `
      <article class="spot-card" data-place-id="${escapeHtml(spot.placeId)}" aria-busy="true">
        <label class="spot-card__select">
          <input type="checkbox" data-select-place value="${escapeHtml(spot.placeId)}" ${selected ? "checked" : ""}>
          <span>Select</span>
        </label>
        <div class="spot-card__media spot-card__media--loading" data-photo>
          <span class="spot-card__media-fallback">Loading photo…</span>
        </div>
        <div class="spot-card__body">
          <p class="spot-card__meta">${escapeHtml(spot.area)} · ${escapeHtml(categoryLabel(spot.category))}</p>
          <h3 class="spot-card__title">Loading store…</h3>
          <p class="spot-card__address">Fetching address from Google Places…</p>
          <p class="spot-card__note">Potential advertising location · subject to retailer approval</p>
          <div class="spot-card__actions">
            <a class="text-link" href="${mapsUrlForPlace(spot.placeId)}" target="_blank" rel="noopener noreferrer">View on Google Maps</a>
            <button type="button" class="btn btn--outline btn--sm" data-request-one value="${escapeHtml(spot.placeId)}">Request this spot</button>
          </div>
          <p class="spot-card__attr" data-attr hidden></p>
        </div>
      </article>
    `;
  }

  function renderGrid() {
    if (!els.grid) return;
    const slice = state.filtered.slice(0, state.visible);
    if (!slice.length) {
      els.grid.innerHTML =
        `<p class="spots-empty">No matching stores. Try another area, category, or search.</p>`;
      return;
    }
    els.grid.innerHTML = slice.map(cardSkeleton).join("");
    slice.forEach((spot) => {
      hydrateCard(spot);
    });
  }

  async function ensureMaps() {
    if (state.mapsReady) return true;
    if (state._mapsPromise) return state._mapsPromise;

    state._mapsPromise = (async () => {
      const key = window.BRANDBEACON_CONFIG?.googleMapsApiKey;
      if (!key) {
        state.mapsError =
          "Google Maps API key is not configured. Set GOOGLE_MAPS_API_KEY on Netlify.";
        setStatus(state.mapsError);
        return false;
      }

      try {
        if (!window.google?.maps?.importLibrary) {
          await loadMapsScript(key);
        }
        await google.maps.importLibrary("places");
        state.mapsReady = true;
        state.mapsError = null;
        setStatus(
          "Potential advertising locations in Bengaluru neighbourhoods. Placement is subject to retailer approval."
        );
        return true;
      } catch (err) {
        state.mapsError =
          "Google Places could not load. Check that Places API (New) is enabled for this key.";
        setStatus(state.mapsError);
        console.error(err);
        return false;
      } finally {
        state._mapsPromise = null;
      }
    })();

    return state._mapsPromise;
  }

  function loadMapsScript(key) {
    return new Promise((resolve, reject) => {
      if (window.google?.maps?.importLibrary) {
        resolve();
        return;
      }
      const existing = document.querySelector("script[data-brandbeacon-maps]");
      if (existing) {
        existing.addEventListener("load", () => resolve());
        existing.addEventListener("error", reject);
        return;
      }
      const script = document.createElement("script");
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=weekly&loading=async`;
      script.async = true;
      script.defer = true;
      script.dataset.brandbeaconMaps = "true";
      script.onload = () => resolve();
      script.onerror = () => reject(new Error("Failed to load Google Maps JS"));
      document.head.appendChild(script);
    });
  }

  async function fetchPlaceDetails(placeId) {
    if (state.details.has(placeId)) return state.details.get(placeId);
    const ready = await ensureMaps();
    if (!ready) {
      const fallback = {
        name: "Store details unavailable",
        address: "Enable Places API (New) to load live Google Places data.",
        photoUrl: null,
        attributions: [],
        mapsUrl: mapsUrlForPlace(placeId),
      };
      state.details.set(placeId, fallback);
      return fallback;
    }

    const place = new google.maps.places.Place({ id: placeId });
    await place.fetchFields({
      fields: [
        "displayName",
        "formattedAddress",
        "location",
        "photos",
        "id",
        "googleMapsURI",
      ],
    });

    let photoUrl = null;
    let attributions = [];
    const photo = place.photos?.[0];
    if (photo) {
      try {
        photoUrl = photo.getURI({ maxWidth: 640, maxHeight: 480 });
        attributions = (photo.authorAttributions || []).map((a) => ({
          displayName: a.displayName,
          uri: a.uri,
        }));
      } catch (err) {
        console.warn("Photo URI unavailable", placeId, err);
      }
    }

    const detail = {
      name: place.displayName || "Unnamed place",
      address: place.formattedAddress || "Address unavailable",
      photoUrl,
      attributions,
      mapsUrl: place.googleMapsURI || mapsUrlForPlace(placeId),
    };
    state.details.set(placeId, detail);
    return detail;
  }

  async function hydrateCard(spot) {
    const card = els.grid?.querySelector(
      `.spot-card[data-place-id="${CSS.escape(spot.placeId)}"]`
    );
    if (!card) return;

    try {
      const detail = await fetchPlaceDetails(spot.placeId);
      card.setAttribute("aria-busy", "false");

      const title = card.querySelector(".spot-card__title");
      const address = card.querySelector(".spot-card__address");
      const media = card.querySelector("[data-photo]");
      const attr = card.querySelector("[data-attr]");
      const mapsLink = card.querySelector(".spot-card__actions .text-link");

      if (title) title.textContent = detail.name;
      if (address) address.textContent = detail.address;
      if (mapsLink) mapsLink.href = detail.mapsUrl;

      if (media) {
        media.classList.remove("spot-card__media--loading");
        if (detail.photoUrl) {
          const img = document.createElement("img");
          img.src = detail.photoUrl;
          img.alt = `Photo of ${detail.name}`;
          img.loading = "lazy";
          img.decoding = "async";
          img.referrerPolicy = "no-referrer";
          img.addEventListener("error", () => {
            media.innerHTML =
              `<span class="spot-card__media-fallback">Photo unavailable</span>`;
          });
          media.innerHTML = "";
          media.appendChild(img);
        } else {
          media.innerHTML =
            `<span class="spot-card__media-fallback">No photo available</span>`;
        }
      }

      if (attr) {
        if (detail.attributions?.length) {
          attr.hidden = false;
          attr.innerHTML =
            "Photo: " +
            detail.attributions
              .map((a) =>
                a.uri
                  ? `<a href="${escapeHtml(a.uri)}" target="_blank" rel="noopener noreferrer">${escapeHtml(a.displayName || "Google user")}</a>`
                  : escapeHtml(a.displayName || "Google user")
              )
              .join(", ");
        } else {
          attr.hidden = true;
          attr.textContent = "";
        }
      }

      if (els.attribution) {
        els.attribution.hidden = false;
      }

      // Re-apply search if user typed while details were loading
      const q = (els.search?.value || "").trim().toLowerCase();
      if (q) {
        const hay = `${detail.name} ${detail.address}`.toLowerCase();
        if (!hay.includes(q) && spot.area.toLowerCase().indexOf(q) === -1) {
          // keep card; filter pass already included by area/category only when details missing
        }
      }
    } catch (err) {
      console.error(err);
      card.setAttribute("aria-busy", "false");
      const title = card.querySelector(".spot-card__title");
      const address = card.querySelector(".spot-card__address");
      const media = card.querySelector("[data-photo]");
      if (title) title.textContent = "Could not load store";
      if (address) address.textContent = "Try again later.";
      if (media) {
        media.classList.remove("spot-card__media--loading");
        media.innerHTML =
          `<span class="spot-card__media-fallback">Photo unavailable</span>`;
      }
    }
  }

  function requestMessage(entries) {
    const lines = [
      "Hi BrandBeacon — I'd like to request these potential advertising spots:",
      "",
    ];
    entries.forEach((entry, i) => {
      lines.push(
        `${i + 1}. ${entry.name} (${categoryLabel(entry.category)}, ${entry.area})`
      );
      lines.push(`   ${entry.address}`);
      lines.push(`   ${entry.mapsUrl}`);
      lines.push("");
    });
    lines.push(
      "Note: I understand placement is subject to retailer approval."
    );
    return lines;
  }

  async function buildEntry(placeId) {
    const spot = state.catalog.spots.find((s) => s.placeId === placeId);
    const detail = await fetchPlaceDetails(placeId);
    return {
      placeId,
      area: spot?.area || "",
      category: spot?.category || "",
      name: detail.name,
      address: detail.address,
      mapsUrl: detail.mapsUrl,
    };
  }

  els.area?.addEventListener("change", applyFilters);
  els.category?.addEventListener("change", applyFilters);
  els.search?.addEventListener("input", () => {
    window.clearTimeout(els.search._t);
    els.search._t = window.setTimeout(applyFilters, 200);
  });

  els.more?.addEventListener("click", () => {
    state.visible = Math.min(
      state.visible + PAGE_SIZE,
      state.filtered.length
    );
    renderGrid();
    updateCount();
  });

  els.grid?.addEventListener("change", (event) => {
    const input = event.target.closest("[data-select-place]");
    if (!input) return;
    const placeId = input.value;
    if (input.checked) {
      state.selected.set(placeId, true);
    } else {
      state.selected.delete(placeId);
    }
    updateSelectedBar();
  });

  els.grid?.addEventListener("click", async (event) => {
    const btn = event.target.closest("[data-request-one]");
    if (!btn) return;
    btn.disabled = true;
    try {
      const entry = await buildEntry(btn.value);
      window.open(whatsappUrl(requestMessage([entry])), "_blank", "noopener");
    } finally {
      btn.disabled = false;
    }
  });

  els.requestSelected?.addEventListener("click", async () => {
    const ids = [...state.selected.keys()];
    if (!ids.length) return;
    els.requestSelected.disabled = true;
    try {
      const entries = [];
      for (const id of ids) entries.push(await buildEntry(id));
      window.open(whatsappUrl(requestMessage(entries)), "_blank", "noopener");
    } finally {
      els.requestSelected.disabled = false;
    }
  });

  els.clearSelected?.addEventListener("click", () => {
    state.selected.clear();
    els.grid
      ?.querySelectorAll("[data-select-place]")
      .forEach((input) => {
        input.checked = false;
      });
    updateSelectedBar();
  });

  setStatus("Loading potential spots…");
  loadCatalog()
    .then(() => {
      setStatus(
        "Potential advertising locations in Bengaluru neighbourhoods. Placement is subject to retailer approval."
      );
      // Warm Maps after first paint of skeletons
      ensureMaps();
    })
    .catch((err) => {
      console.error(err);
      setStatus("Could not load the spots catalog.");
    });
})();
