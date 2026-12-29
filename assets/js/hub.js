(() => {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const root = document.documentElement;
  const body = document.body;
  const cards = [...document.querySelectorAll(".hub-card")];
  let bootComplete = false;

  try {
    bootComplete = window.localStorage.getItem("cb_boot_done") === "1";
  } catch {
    bootComplete = false;
  }

  if (!reducedMotion) {
    body.classList.add(bootComplete ? "hub-boot-return" : "hub-boot-first");
    if (!bootComplete) {
      window.setTimeout(() => {
        try {
          window.localStorage.setItem("cb_boot_done", "1");
        } catch {
          return;
        }
      }, 4250);
    }
  }

  if (!reducedMotion && finePointer) {
    let targetX = window.innerWidth / 2;
    let targetY = window.innerHeight * 0.45;
    let currentX = targetX;
    let currentY = targetY;
    let targetDriftX = 0;
    let targetDriftY = 0;
    let currentDriftX = 0;
    let currentDriftY = 0;
    let frame = 0;

    function animatePointer() {
      currentX += (targetX - currentX) * 0.14;
      currentY += (targetY - currentY) * 0.14;
      currentDriftX += (targetDriftX - currentDriftX) * 0.1;
      currentDriftY += (targetDriftY - currentDriftY) * 0.1;
      root.style.setProperty("--hub-pointer-x", `${currentX}px`);
      root.style.setProperty("--hub-pointer-y", `${currentY}px`);

      cards.forEach((card, index) => {
        const distance = 5 + (index % 3) * 1.5;
        const direction = index % 2 === 0 ? 1 : -1;
        card.style.setProperty("--parallax-x", `${currentDriftX * distance * direction}px`);
        card.style.setProperty("--parallax-y", `${currentDriftY * distance}px`);
      });

      if (
        Math.abs(targetX - currentX) > 0.5 ||
        Math.abs(targetY - currentY) > 0.5 ||
        Math.abs(targetDriftX - currentDriftX) > 0.005 ||
        Math.abs(targetDriftY - currentDriftY) > 0.005
      ) {
        frame = window.requestAnimationFrame(animatePointer);
      } else {
        frame = 0;
      }
    }

    document.addEventListener("mousemove", (event) => {
      targetX = event.clientX;
      targetY = event.clientY;
      targetDriftX = (event.clientX / window.innerWidth - 0.5) * 2;
      targetDriftY = (event.clientY / window.innerHeight - 0.5) * 2;
      if (!frame) frame = window.requestAnimationFrame(animatePointer);
    }, { passive: true });

    cards.forEach((card) => {
      card.addEventListener("pointermove", (event) => {
        const bounds = card.getBoundingClientRect();
        card.style.setProperty("--spot-x", `${event.clientX - bounds.left}px`);
        card.style.setProperty("--spot-y", `${event.clientY - bounds.top}px`);
      }, { passive: true });
    });
  }

  if (reducedMotion) return;

  cards.forEach((card) => {
    card.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      const bounds = card.getBoundingClientRect();
      const ripple = document.createElement("span");
      ripple.className = "hub-ripple";
      ripple.style.left = `${event.clientX - bounds.left}px`;
      ripple.style.top = `${event.clientY - bounds.top}px`;
      card.append(ripple);
      window.setTimeout(() => ripple.remove(), 650);
    });
  });
})();
