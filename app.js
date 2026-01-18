const API_KEY = "2da364bd21dc42a33821a351f3cce93f";

/* ================== STATO ================== */
let map = null;
let currentLocation = null;
let activeFavoriteKey = null;
let savedMarkers = [];
let userMarker = null;
let cloudLayerA, cloudLayerB, cloudFadeTimer;

/* ================== ICONE ================== */
const userIcon = L.icon({
  iconUrl: "icons/marker-red.png",
  shadowUrl: "icons/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  shadowSize: [41, 41]
});

/* ================== STATUS ================== */
let statusTimer = null;
function showStatus(msg) {
  const el = document.getElementById("statusMsg");
  if (!el) return;

  el.innerText = msg;
  el.style.display = "block";
  el.style.opacity = "1";

  if (statusTimer) clearTimeout(statusTimer);
  statusTimer = setTimeout(() => {
    el.style.opacity = "0";
    setTimeout(() => (el.style.display = "none"), 400);
  }, 3000);
}

/* ================== UTILS ================== */
function getFavorites() {
  return JSON.parse(localStorage.getItem("favorites")) || [];
}

function isLocationSaved(lat, lon) {
  return getFavorites().some(f =>
    Math.abs(f.lat - lat) < 0.0001 &&
    Math.abs(f.lon - lon) < 0.0001
  );
}

function getSavedLocationByCoords(lat, lon) {
  return getFavorites().find(f =>
    Math.abs(f.lat - lat) < 0.0001 &&
    Math.abs(f.lon - lon) < 0.0001
  );
}

/* ================== MAP ================== */
function initMap() {
  if (map) return;

  map = L.map("map").setView([44.5, 9.0], 8);

  L.tileLayer(
    "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    { attribution: "Esri" }
  ).addTo(map);

  L.tileLayer(
    "https://{s}.basemaps.cartocdn.com/light_only_labels/{z}/{x}/{y}.png"
  ).addTo(map);

  map.on("click", onMapClick);
}

/* ================== GEOLOCALIZZAZIONE ================== */
function loadUserLocation() {
  if (!navigator.geolocation) {
    showStatus("📍 Geolocalizzazione non supportata");
    return;
  }

  navigator.geolocation.getCurrentPosition(
    pos => {
      const lat = pos.coords.latitude;
      const lon = pos.coords.longitude;

      const saved = getSavedLocationByCoords(lat, lon);

      currentLocation = {
        name: saved ? saved.name : "Posizione attuale",
        lat,
        lon
      };

      if (saved) {
        document.getElementById("saveBtn").style.display = "none";
        activeFavoriteKey = lat + "," + lon;
      } else {
        document.getElementById("saveBtn").style.display = "inline-block";
      }

      loadWeather(lat, lon, false);
      showUserMarker(lat, lon);
    },
    () => {
      showStatus("📍 Posizione non disponibile");
    },
    { timeout: 8000 }
  );
}

function showUserMarker(lat, lon) {
  if (!map) return;
  if (userMarker) map.removeLayer(userMarker);

  userMarker = L.marker([lat, lon], { icon: userIcon })
    .addTo(map)
    .bindPopup("📍 Sei qui");
}

/* ================== SEARCH ================== */
async function searchCity() {
  const q = document.getElementById("cityInput").value.trim();
  if (!q) return;

  const res = await fetch(
    `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(q)}&limit=1`,
    { headers: { "User-Agent": "MeteoLocaleApp/1.0" } }
  );
  const data = await res.json();
  if (!data.length) return showStatus("❌ Località non trovata");

  currentLocation = {
    name: data[0].display_name.split(",")[0],
    lat: +data[0].lat,
    lon: +data[0].lon
  };

  document.getElementById("saveBtn").style.display =
    isLocationSaved(currentLocation.lat, currentLocation.lon)
      ? "none"
      : "inline-block";

  loadWeather(currentLocation.lat, currentLocation.lon, false);
}

/* ================== WEATHER ================== */
async function loadWeather(lat, lon, fromFavorite) {
  const res = await fetch(
    `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&units=metric&appid=${API_KEY}`
  );
  const w = await res.json();

  document.getElementById("temp").innerHTML = `
    <div style="font-size:1.1rem; opacity:.85">${currentLocation.name}</div>
    <div style="font-size:3rem; font-weight:bold">${w.main.temp.toFixed(1)} °C</div>
  `;

  document.getElementById("details").innerText =
    `Min ${w.main.temp_min}°  Max ${w.main.temp_max}°`;

  loadMap(lat, lon, fromFavorite);
}

/* ================== MAP + NUVOLE ================== */
function loadMap(lat, lon, fromFavorite) {
  initMap();
  map.setView([lat, lon], fromFavorite ? 15 : 8);

  if (cloudLayerA) map.removeLayer(cloudLayerA);
  if (cloudLayerB) map.removeLayer(cloudLayerB);
  if (cloudFadeTimer) clearInterval(cloudFadeTimer);

  cloudLayerA = L.tileLayer(
    `https://tile.openweathermap.org/map/clouds_new/{z}/{x}/{y}.png?appid=${API_KEY}`,
    { opacity: 0.9 }
  ).addTo(map);

  cloudLayerB = L.tileLayer(
    `https://tile.openweathermap.org/map/clouds_new/{z}/{x}/{y}.png?appid=${API_KEY}&t=${Date.now()}`,
    { opacity: 0 }
  ).addTo(map);

  let showA = true;
  cloudFadeTimer = setInterval(() => {
    cloudLayerA.setOpacity(showA ? 0 : 0.9);
    cloudLayerB.setOpacity(showA ? 0.9 : 0);
    showA = !showA;
  }, 1500);

  drawSavedMarkers();
}

/* ================== MAP CLICK ================== */
function onMapClick(e) {
  const { lat, lng } = e.latlng;

  const html = `
    <strong>📍 Punto selezionato</strong><br><br>
    <input id="pointName" placeholder="Nome punto" style="width:100%;padding:4px"><br><br>
    <button onclick="saveClickedPoint(${lat},${lng})">⭐ Salva punto</button>
  `;

  L.popup().setLatLng(e.latlng).setContent(html).openOn(map);
}

/* ================== SAVE ================== */
function saveClickedPoint(lat, lon) {
  const input = document.getElementById("pointName");
  if (!input || !input.value.trim()) return;

  const favs = getFavorites();
  if (isLocationSaved(lat, lon)) return showStatus("⚠️ Punto già salvato");

  favs.push({ name: input.value.trim(), lat, lon });
  localStorage.setItem("favorites", JSON.stringify(favs));

  activeFavoriteKey = lat + "," + lon;
  loadFavorites();
  drawSavedMarkers();
  map.closePopup();
}

function saveCurrent() {
  if (!currentLocation) return;

  if (isLocationSaved(currentLocation.lat, currentLocation.lon)) {
    document.getElementById("saveBtn").style.display = "none";
    return;
  }

  const favs = getFavorites();
  favs.push(currentLocation);
  localStorage.setItem("favorites", JSON.stringify(favs));

  activeFavoriteKey = currentLocation.lat + "," + currentLocation.lon;
  loadFavorites();
  drawSavedMarkers();
  document.getElementById("saveBtn").style.display = "none";
}

/* ================== FAVORITES ================== */
function drawSavedMarkers() {
  savedMarkers.forEach(m => map.removeLayer(m));
  savedMarkers = [];

  getFavorites().forEach(f => {
    const m = L.marker([f.lat, f.lon]).addTo(map);
    m.bindPopup(`<strong>${f.name}</strong>`);
    savedMarkers.push(m);
  });
}

function openFavorite(loc) {
  currentLocation = loc;
  activeFavoriteKey = loc.lat + "," + loc.lon;
  loadWeather(loc.lat, loc.lon, true);
  loadFavorites();
}

/* ===== MENU LONG PRESS ===== */
function showFavoriteMenu(loc) {
  const html = `
    <div style="font-size:0.75rem">
      <div style="margin-bottom:6px;opacity:.8">
        📍 <strong>${loc.name}</strong>
      </div>
      <button style="width:100%;margin-bottom:4px"
        onclick="renameFavoriteByCoords(${loc.lat},${loc.lon})">
        ✏️ Rinomina
      </button>
      <button style="width:100%;background:#c0392b"
        onclick="deleteFavoriteByCoords(${loc.lat},${loc.lon})">
        🗑️ Elimina
      </button>
    </div>
  `;
  L.popup({
  maxWidth: 200,
  autoPan: false,
  closeButton: true,
  className: "fav-menu-popup"
})
  .setLatLng(map.getCenter())   // 👈 SEMPRE STESSA POSIZIONE
  .setContent(html)
  .openOn(map);

}

/* ================== RENAME / DELETE ================== */
function renameFavoriteByCoords(lat, lon) {
  const favs = getFavorites();
  const f = favs.find(x => x.lat === lat && x.lon === lon);
  if (!f) return;

  const name = prompt("Nuovo nome:", f.name);
  if (!name || !name.trim()) return;

  f.name = name.trim();
  localStorage.setItem("favorites", JSON.stringify(favs));

  loadFavorites();
  drawSavedMarkers();

  map.closePopup();   // ✅ CHIUDE IL POPUP (FIX)
}

function deleteFavoriteByCoords(lat, lon) {
  let favs = getFavorites();
  favs = favs.filter(f => !(f.lat === lat && f.lon === lon));
  localStorage.setItem("favorites", JSON.stringify(favs));
  loadFavorites();
  drawSavedMarkers();
  map.closePopup();
}

/* ================== CAROUSEL ================== */
function loadFavorites() {
  const box = document.getElementById("favCarousel");
  box.innerHTML = "";

  const favs = getFavorites();

  favs.forEach(loc => {
    const card = document.createElement("div");
    card.className = "fav-card";

    const key = loc.lat + "," + loc.lon;
    const isActive = key === activeFavoriteKey;

    if (isActive) {
      card.classList.add("active");
    }

    let pressTimer;

    // long press → menu
    const startPress = () => {
      pressTimer = setTimeout(() => {
        showFavoriteMenu(loc);
      }, 600);
    };
    const endPress = () => clearTimeout(pressTimer);

    card.addEventListener("mousedown", startPress);
    card.addEventListener("mouseup", endPress);
    card.addEventListener("mouseleave", endPress);
    card.addEventListener("touchstart", startPress);
    card.addEventListener("touchend", endPress);

    // click / tap → apri preferito + centra
    card.onclick = () => {
      openFavorite(loc);

      // centra SEMPRE il preferito selezionato
      card.scrollIntoView({
        behavior: "smooth",
        inline: "center",
        block: "nearest"
      });
    };

    const name = document.createElement("div");
    name.className = "fav-card-name";
    name.innerText = loc.name;

    card.appendChild(name);
    box.appendChild(card);

    // se attivo all'avvio, centratura automatica
    if (isActive) {
      setTimeout(() => {
        card.scrollIntoView({
          behavior: "smooth",
          inline: "center",
          block: "nearest"
        });
      }, 50);
    }
  });
}


/* ================== START ================== */
loadFavorites();
initMap();
drawSavedMarkers();
loadUserLocation();

// ===== Detect PWA standalone mode =====
function isStandalonePWA() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true
  );
}

if (isStandalonePWA()) {
  document.body.classList.add("pwa");
}
