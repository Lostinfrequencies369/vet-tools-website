// --- Helpers for mapping JSON rows to internal disease objects ---

function splitList(str) {
  if (!str) return [];
  return String(str)
    .split(";")
    .map(s => s.trim())
    .filter(Boolean);
}

function mapRowToDisease(row) {
  const lesionsText = [
    row.lesion_text_1,
    row.lesion_text_2,
    row.lesion_text_3,
    row.lesion_text_4
  ].filter(Boolean);

  const images = splitList(row.image_files);
  return {
    id: row.disease_id || row.id || "",
    name: row.display_name || row.name || "",
    category: row.category || "",
    species: row.species || "",
    system: row.system || "",
    synonyms: splitList(row.synonyms),
    keywords: splitList(row.keywords),
    clinicalSigns: splitList(row.clinical_sign_codes),
    lesions: splitList(row.lesion_codes),
    lesionsText,
    findings: row.findings || "",
    images
  };
}

// --- DOM references ---

const searchInput = document.getElementById("searchInput");
const diseaseGrid = document.getElementById("diseaseGrid");
const totalCountSpan = document.getElementById("totalCount");
const visibleCountSpan = document.getElementById("visibleCount");
const resultsInfo = document.getElementById("resultsInfo");
const noResultsDiv = document.getElementById("noResults");
const alphabetBar = document.getElementById("alphabetBar");
const activeFiltersSpan = document.getElementById("activeFilters");

const clinicalSignsSelect = document.getElementById("clinicalSignsSelect");
const lesionSelect = document.getElementById("lesionSelect");

const modalBackdrop = document.getElementById("modalBackdrop");
const modalImage = document.getElementById("modalImage");
const modalImageDots = document.getElementById("modalImageDots");
const modalTitle = document.getElementById("modalTitle");
const modalSubtitle = document.getElementById("modalSubtitle");
const modalLesions = document.getElementById("modalLesions");
const modalClinicalSigns = document.getElementById("modalClinicalSigns");
const modalFindings = document.getElementById("modalFindings");
const modalTags = document.getElementById("modalTags");
const closeModalBtn = document.getElementById("closeModalBtn");

let allDiseases = [];
let filteredDiseases = [];
let activeLetter = null;

let cardSlideTimers = [];
let modalSlideTimer = null;
let modalImages = [];
let modalImageIndex = 0;

const PLACEHOLDER_IMAGE = "images/placeholder.jpg";

// --- Alphabet bar setup ---

const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
letters.forEach(letter => {
  const btn = document.createElement("div");
  btn.className = "alphabet-btn";
  btn.textContent = letter;
  btn.dataset.letter = letter;
  btn.addEventListener("click", () => {
    if (activeLetter === letter) {
      activeLetter = null;
    } else {
      activeLetter = letter;
    }
    updateAlphabetButtons();
    applyFilters();
  });
  alphabetBar.appendChild(btn);
});

function updateAlphabetButtons() {
  const buttons = alphabetBar.querySelectorAll(".alphabet-btn");
  buttons.forEach(btn => {
    if (btn.dataset.letter === activeLetter) {
      btn.classList.add("active");
    } else {
      btn.classList.remove("active");
    }
  });
}

function norm(str) {
  return (str || "").toLowerCase();
}

function getMultiSelectValues(selectEl) {
  return Array.from(selectEl.options)
    .filter(o => o.selected)
    .map(o => o.value);
}

// --- Filter logic ---

function applyFilters() {
  if (!allDiseases.length) return;

  const q = norm(searchInput.value);
  const selectedSigns = getMultiSelectValues(clinicalSignsSelect);
  const selectedLesions = getMultiSelectValues(lesionSelect);

  filteredDiseases = allDiseases
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name))
    .filter(d => {
      if (activeLetter) {
        if (!d.name || d.name[0].toUpperCase() !== activeLetter) return false;
      }

      if (selectedSigns.length > 0) {
        const cs = d.clinicalSigns || [];
        const hasAllSigns = selectedSigns.every(s => cs.includes(s));
        if (!hasAllSigns) return false;
      }

      if (selectedLesions.length > 0) {
        const ls = d.lesions || [];
        const hasAllLesions = selectedLesions.every(l => ls.includes(l));
        if (!hasAllLesions) return false;
      }

      if (!q.trim()) return true;

      const haystack = [
        d.name,
        d.category,
        d.species,
        d.system,
        ...(d.synonyms || []),
        ...(d.keywords || []),
        ...(d.clinicalSigns || []),
        ...(d.lesions || []),
        ...(d.lesionsText || []),
        d.findings
      ]
        .join(" | ")
        .toLowerCase();

      return haystack.includes(q);
    });

  renderGrid();
  updateActiveFiltersText();
}

function updateActiveFiltersText() {
  const selectedSigns = getMultiSelectValues(clinicalSignsSelect);
  const selectedLesions = getMultiSelectValues(lesionSelect);
  const parts = [];

  if (activeLetter) parts.push("A–Z: " + activeLetter);
  if (selectedSigns.length) parts.push("Clinical signs: " + selectedSigns.length);
  if (selectedLesions.length) parts.push("Lesions: " + selectedLesions.length);
  if (searchInput.value.trim()) parts.push('Search: "' + searchInput.value.trim() + '"');

  activeFiltersSpan.textContent = parts.length
    ? "Active filters: " + parts.join(" | ")
    : "Active filters: None";
}

// --- Card rendering + image auto-rotation ---

function clearCardSlideTimers() {
  cardSlideTimers.forEach(id => clearInterval(id));
  cardSlideTimers = [];
}

function renderGrid() {
  diseaseGrid.innerHTML = "";
  clearCardSlideTimers();

  totalCountSpan.textContent = "Total diseases: " + allDiseases.length;
  visibleCountSpan.textContent = "Visible: " + filteredDiseases.length;

  if (filteredDiseases.length === 0) {
    noResultsDiv.style.display = "block";
    resultsInfo.textContent =
      "No match. Try removing some filters or changing the search or A–Z selection.";
    return;
  } else {
    noResultsDiv.style.display = "none";
  }

  if (
    searchInput.value.trim() ||
    activeLetter ||
    getMultiSelectValues(clinicalSignsSelect).length ||
    getMultiSelectValues(lesionSelect).length
  ) {
    resultsInfo.textContent =
      "Filtered view. Click on any card for full lesions, clinical signs and interpretation.";
  } else {
    resultsInfo.textContent =
      "Showing all diseases in alphabetical order. Use filters for targeted identification.";
  }

  filteredDiseases.forEach(d => {
    const card = document.createElement("div");
    card.className = "card";
    card.addEventListener("click", () => openModal(d));

    const imgWrap = document.createElement("div");
    imgWrap.className = "card-img-wrapper";

    const img = document.createElement("img");
    const images = d.images && d.images.length ? d.images : [PLACEHOLDER_IMAGE];
    img.src = images[0];
    img.alt = d.name || "Disease image";

    const badge = document.createElement("div");
    badge.className = "card-badge";
    badge.textContent = d.system || d.category || "System";

    imgWrap.appendChild(img);
    imgWrap.appendChild(badge);

    const body = document.createElement("div");
    body.className = "card-body";

    const title = document.createElement("h3");
    title.className = "card-title";
    title.textContent = d.name || "Disease";

    const subtitle = document.createElement("p");
    subtitle.className = "card-subtitle";
    subtitle.textContent = `${d.species || ""}${d.category ? " • " + d.category : ""}`;

    const lesions = document.createElement("div");
    lesions.className = "card-lesions";
    const firstLesionText = (d.lesionsText || [])[0] || "";
    lesions.textContent = firstLesionText
      ? "Key lesion: " + firstLesionText
      : "Key lesion: –";

    const chipRow = document.createElement("div");
    chipRow.className = "chip-row";

    if (d.system) {
      const chip = document.createElement("span");
      chip.className = "chip";
      chip.textContent = d.system;
      chipRow.appendChild(chip);
    }

    if (d.species) {
      const chip = document.createElement("span");
      chip.className = "chip";
      chip.textContent = d.species;
      chipRow.appendChild(chip);
    }

    if (d.category) {
      const chip = document.createElement("span");
      chip.className = "chip";
      chip.textContent = d.category;
      chipRow.appendChild(chip);
    }

    body.appendChild(title);
    body.appendChild(subtitle);
    body.appendChild(lesions);
    body.appendChild(chipRow);

    card.appendChild(imgWrap);
    card.appendChild(body);
    diseaseGrid.appendChild(card);

    // Auto-rotate card image if multiple images are present
    if (images.length > 1) {
      let idx = 0;
      const timerId = setInterval(() => {
        idx = (idx + 1) % images.length;
        img.src = images[idx];
      }, 5000); // 5 seconds
      cardSlideTimers.push(timerId);
    }
  });
}

// --- Modal logic + image slideshow ---

function openModal(d) {
  const images = d.images && d.images.length ? d.images : [PLACEHOLDER_IMAGE];
  modalImages = images.slice();
  modalImageIndex = 0;
  modalImage.src = modalImages[0];
  modalImage.alt = d.name || "Disease image";

  modalTitle.textContent = d.name || "";
  modalSubtitle.textContent = `${d.species || ""}${d.system ? " • " + d.system : ""}${
    d.category ? " • " + d.category : ""
  }`;

  modalTags.innerHTML = "";
  if (d.synonyms && d.synonyms.length) {
    d.synonyms.forEach(s => {
      const tag = document.createElement("span");
      tag.className = "tag";
      tag.textContent = s;
      modalTags.appendChild(tag);
    });
  }

  modalLesions.innerHTML = "";
  (d.lesionsText || []).forEach(l => {
    const li = document.createElement("li");
    li.textContent = l;
    modalLesions.appendChild(li);
  });

  modalClinicalSigns.innerHTML = "";
  (d.clinicalSigns || []).forEach(cs => {
    const li = document.createElement("li");
    li.textContent = cs.replace(/-/g, " ");
    modalClinicalSigns.appendChild(li);
  });

  modalFindings.textContent = d.findings || "";

  // Image dots
  modalImageDots.innerHTML = "";
  modalImages.forEach((_, i) => {
    const dot = document.createElement("div");
    dot.className = "image-dot" + (i === 0 ? " active" : "");
    modalImageDots.appendChild(dot);
  });

  // Start modal slideshow if multiple
  if (modalSlideTimer) clearInterval(modalSlideTimer);
  if (modalImages.length > 1) {
    modalSlideTimer = setInterval(() => {
      modalImageIndex = (modalImageIndex + 1) % modalImages.length;
      modalImage.src = modalImages[modalImageIndex];
      updateModalDots();
    }, 5000);
  }

  modalBackdrop.classList.add("active");
}

function updateModalDots() {
  const dots = modalImageDots.querySelectorAll(".image-dot");
  dots.forEach((dot, i) => {
    if (i === modalImageIndex) dot.classList.add("active");
    else dot.classList.remove("active");
  });
}

function closeModal() {
  modalBackdrop.classList.remove("active");
  if (modalSlideTimer) {
    clearInterval(modalSlideTimer);
    modalSlideTimer = null;
  }
}

// --- Event listeners ---

searchInput.addEventListener("input", applyFilters);
clinicalSignsSelect.addEventListener("change", applyFilters);
lesionSelect.addEventListener("change", applyFilters);

closeModalBtn.addEventListener("click", closeModal);
modalBackdrop.addEventListener("click", e => {
  if (e.target === modalBackdrop) closeModal();
});

document.addEventListener("keydown", e => {
  if (e.key === "Escape") closeModal();
});

// --- Load data and initialize ---

fetch("diseases.json")
  .then(res => res.json())
  .then(rows => {
    allDiseases = rows.map(mapRowToDisease);
    totalCountSpan.textContent = "Total diseases: " + allDiseases.length;
    applyFilters();
  })
  .catch(err => {
    console.error("Error loading diseases.json", err);
    resultsInfo.textContent = "Error loading disease data.";
  });

// --- PWA: register service worker if available ---

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("service-worker.js").catch(err => {
      console.warn("Service worker registration failed:", err);
    });
  });
}
