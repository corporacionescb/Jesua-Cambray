const statusBadge = document.querySelector("#stream-status");
const viewerCount = document.querySelector("#viewer-count");

async function updateStreamStatus() {
  try {
    const response = await fetch("/api/stream/status");
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const status = await response.json();
    const isOnline = status.online === true;

    statusBadge.textContent = isOnline ? "🔴 EN VIVO" : "⚫ OFFLINE";
    statusBadge.setAttribute(
      "aria-label",
      `Estado de la transmisión: ${isOnline ? "en vivo" : "sin conexión"}`,
    );
    statusBadge.classList.toggle("is-live", isOnline);

    if (Number.isFinite(status.viewers)) {
      viewerCount.textContent = `${status.viewers} espectadores`;
      viewerCount.hidden = false;
    } else {
      viewerCount.hidden = true;
    }
  } catch (error) {
    console.error("No se pudo consultar el estado de la transmisión:", error);
  }
}

updateStreamStatus();
window.setInterval(updateStreamStatus, 15000);
