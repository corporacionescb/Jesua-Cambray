const streamKeyInput = document.querySelector("#stream-key");
const copyButton = document.querySelector("#copy-stream-key");
const saveKeyButton = document.querySelector("#save-stream-key");
const copyStatus = document.querySelector("#copy-status");
const saveKeyStatus = document.querySelector("#save-key-status");
const statusBadge = document.querySelector("#stream-status");
const viewerCount = document.querySelector("#viewer-count");
const statusMessage = document.querySelector("#status-message");
const destinationMessage = document.querySelector("#destination-message");
const destinationInputs = document.querySelectorAll(".destination-list input[type='checkbox']");
const destinationsStorageKey = "corporaciones-cb-destinos-streaming";
const authTokenStorageKey = "token";
const adminLoginNotice = document.querySelector("#admin-login-notice");

let sessionUser;
try {
  sessionUser = JSON.parse(localStorage.getItem("user") || "null");
} catch {
  sessionUser = null;
}
const isAdmin = Boolean(
  localStorage.getItem(authTokenStorageKey) &&
  sessionUser &&
  sessionUser.role === "admin",
);
adminLoginNotice.hidden = isAdmin;
if (!isAdmin) saveKeyButton.disabled = true;

async function updateStreamStatus() {
  try {
    const token = localStorage.getItem(authTokenStorageKey);
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    const response = await fetch("/api/stream/status", { headers, cache: "no-store" });
    if (response.status === 401) {
      statusMessage.textContent = "Sesión requerida.";
      return;
    }
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const status = await response.json();
    const isOnline = status.online === true;
    statusBadge.textContent = isOnline ? "🔴 EN VIVO" : "⚫ SIN CONEXIÓN";
    statusBadge.setAttribute(
      "aria-label",
      `Estado de la transmisión: ${isOnline ? "en vivo" : "sin conexión"}`,
    );
    statusBadge.classList.toggle("is-live", isOnline);
    viewerCount.textContent = Number.isFinite(status.viewers)
      ? String(status.viewers)
      : "No disponible";
    streamKeyInput.placeholder = status.hasKey === true
      ? (status.streamKeyMasked ? `••••${status.streamKeyMasked}` : "Clave guardada")
      : "PENDIENTE";
    statusMessage.textContent = "";
  } catch (error) {
    statusMessage.textContent = "No se pudo actualizar el estado del canal. Inténtalo de nuevo.";
    console.error("Error al consultar el estado del streaming:", error);
  }
}

function loadDestinations() {
  try {
    const savedDestinations = localStorage.getItem(destinationsStorageKey);
    if (savedDestinations) {
      const selection = JSON.parse(savedDestinations);
      if (!selection || typeof selection !== "object" || Array.isArray(selection)) {
        throw new Error("Formato de destinos guardados no válido");
      }
      destinationInputs.forEach((input) => {
        input.checked = selection[input.name] === true;
      });
    }
  } catch (error) {
    destinationMessage.textContent = "No se pudo cargar la selección guardada.";
    console.error("Error al cargar los destinos guardados:", error);
  }
}

function saveDestinations() {
  try {
    const selection = {};
    destinationInputs.forEach((input) => {
      selection[input.name] = input.checked;
    });
    localStorage.setItem(destinationsStorageKey, JSON.stringify(selection));
    destinationMessage.textContent = "Selección guardada en este navegador.";
  } catch (error) {
    destinationMessage.textContent = "No se pudo guardar la selección en este navegador.";
    console.error("Error al guardar los destinos:", error);
  }
}

loadDestinations();
destinationInputs.forEach((input) => input.addEventListener("change", saveDestinations));
updateStreamStatus();
window.setInterval(updateStreamStatus, 15000);

copyButton.addEventListener("click", async () => {
  const key = streamKeyInput.value.trim();
  if (!key) {
    copyStatus.textContent = "Escribe la clave para copiarla; no se copia la versión enmascarada.";
    return;
  }
  try {
    await navigator.clipboard.writeText(key);
    copyStatus.textContent = "Clave copiada.";
  } catch (error) {
    copyStatus.textContent = "No se pudo copiar la clave desde este navegador.";
    console.error("Error al copiar la clave de transmisión:", error);
  }
});

saveKeyButton.addEventListener("click", async () => {
  const key = streamKeyInput.value.trim();
  if (!key) {
    saveKeyStatus.textContent = "Escribe una clave antes de guardarla.";
    return;
  }

  saveKeyButton.disabled = true;
  try {
    const token = localStorage.getItem(authTokenStorageKey);
    if (!token) {
      saveKeyStatus.textContent = "Sesión requerida. Inicia sesión para guardar la clave.";
      return;
    }

    const response = await fetch("/api/stream/key", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ key }),
    });
    const data = await response.json();
    if (response.status === 401) {
      saveKeyStatus.textContent = "Sesión requerida. Inicia sesión para guardar la clave.";
      return;
    }
    if (response.status === 403) {
      saveKeyStatus.textContent = "Se requieren permisos de administrador.";
      return;
    }
    if (!response.ok) {
      throw new Error(data.message || "No se pudo guardar la clave.");
    }

    streamKeyInput.value = "";
    saveKeyStatus.textContent = "✅ Clave guardada.";
    copyStatus.textContent = "";
    await updateStreamStatus();
  } catch (error) {
    saveKeyStatus.textContent = "No se pudo guardar la clave. Revisa la conexión e inténtalo de nuevo.";
    console.error("Error al guardar la clave de streaming.");
  } finally {
    saveKeyButton.disabled = false;
  }
});
