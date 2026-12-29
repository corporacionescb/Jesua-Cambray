(() => {
  const STORAGE_KEY = "corporaciones-cb-cuentas-accesos-v1";
  const CATEGORIES = ["Infraestructura", "Streaming", "Grabación/edición", "Consola", "Dominio/otros"];
  const SERVICIOS_OBLIGATORIOS = [
    "GitHub",
    "Railway",
    "MongoDB Atlas",
    "Owncast",
    "YouTube Studio",
    "Twitch",
    "OBS Studio",
    "OpenCut",
    "OpenShot",
    "PlayStation",
  ];
  const STATUS_OPTIONS = [
    { value: "configured", label: "✅ Configurada", className: "account-status-configured" },
    { value: "pending", label: "⏳ Pendiente", className: "account-status-pending" },
    { value: "review", label: "⚠️ Revisar", className: "account-status-review" },
  ];
  const DEFAULT_ACCOUNTS = [
    ["github", "Infraestructura", "GitHub", "https://github.com"],
    ["railway", "Infraestructura", "Railway", "https://railway.app"],
    ["mongodb-atlas", "Infraestructura", "MongoDB Atlas", "https://cloud.mongodb.com"],
    ["owncast", "Streaming", "Owncast docs", "https://owncast.online/docs/"],
    ["youtube", "Streaming", "YouTube Studio", "https://studio.youtube.com"],
    ["twitch", "Streaming", "Twitch", "https://dashboard.twitch.tv"],
    ["obs", "Grabación/edición", "OBS", "https://obsproject.com"],
    ["opencut", "Grabación/edición", "OpenCut", "https://github.com/opencut-app/OpenCut"],
    ["openshot", "Grabación/edición", "OpenShot", "https://www.openshot.org"],
    ["playstation", "Consola", "PS5/PlayStation", "https://www.playstation.com"],
    ["personalizada-1", "Dominio/otros", "", ""],
    ["personalizada-2", "Dominio/otros", "", ""],
  ].map(([id, category, name, url]) => ({
    id,
    category,
    name,
    url,
    status: "pending",
    username: "",
    note: "",
    placeholder: id.startsWith("personalizada-"),
    hasKey: false,
    keyMasked: "",
  }));

  const groups = document.querySelector("#account-groups");
  const search = document.querySelector("#account-search");
  const message = document.querySelector("#accounts-message");
  const emptyMessage = document.querySelector("#accounts-empty");
  const accountsLoginNotice = document.querySelector("#accounts-login-notice");
  const requiredSummary = document.querySelector("#required-services-summary");
  const requiredList = document.querySelector("#required-services-list");
  const form = document.querySelector("#add-account-form");
  const importInput = document.querySelector("#import-accounts");
  let accounts = [];
  let serviciosRegistrados = new Set();

  function notify(text, isError = false) {
    message.textContent = text;
    message.classList.toggle("is-error", isError);
  }

  async function accountsApiFetch(url, options = {}) {
    const token = localStorage.getItem("token");
    if (!token) {
      accountsLoginNotice.hidden = false;
      throw new Error("Sesión requerida");
    }

    const response = await fetch(url, {
      ...options,
      headers: {
        ...(options.headers || {}),
        Authorization: `Bearer ${token}`,
      },
    });
    if (response.status === 401) {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      accountsLoginNotice.hidden = false;
      window.location.assign("./login.html");
    }
    return response;
  }

  function makeId() {
    return `cuenta-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function normalizeUrl(value, allowEmpty) {
    const text = typeof value === "string" ? value.trim() : "";
    if (!text && allowEmpty) return "";
    let url;
    try {
      url = new URL(text);
    } catch {
      throw new Error("Escribe una URL válida con http:// o https://.");
    }
    if (!["http:", "https:"].includes(url.protocol)) {
      throw new Error("La URL debe usar http:// o https://.");
    }
    return url.href;
  }

  function normalizeAccount(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      throw new Error("Registro de cuenta no válido.");
    }
    const placeholder = raw.placeholder === true;
    const name = typeof raw.name === "string" ? raw.name.trim().slice(0, 100) : "";
    if (!CATEGORIES.includes(raw.category) || (!name && !placeholder)) {
      throw new Error("Faltan datos de una cuenta.");
    }
    const url = normalizeUrl(raw.url, placeholder);
    if (!url && !placeholder) throw new Error("Cada cuenta debe tener una URL.");
    const status = STATUS_OPTIONS.some((option) => option.value === raw.status)
      ? raw.status
      : "pending";
    return {
      id: typeof raw.id === "string" && raw.id ? raw.id : makeId(),
      category: raw.category,
      name,
      url,
      status,
      username: typeof raw.username === "string" ? raw.username.slice(0, 200) : "",
      note: typeof raw.note === "string" ? raw.note.slice(0, 1000) : "",
      placeholder,
      hasKey: false,
      keyMasked: "",
    };
  }

  function cacheRecord(account) {
    return {
      id: account.id,
      category: account.category,
      name: account.name,
      url: account.url,
      status: account.status,
      username: account.username,
      note: account.note,
      placeholder: account.placeholder,
    };
  }

  function saveAccounts(successMessage) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(accounts.map(cacheRecord)));
      notify(successMessage || "");
      return true;
    } catch (error) {
      notify("No se pudieron guardar los datos locales de la cuenta.", true);
      console.error("Error al guardar los datos locales de cuentas.");
      return false;
    }
  }

  function loadAccounts() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === null) {
        accounts = DEFAULT_ACCOUNTS.map(normalizeAccount);
        saveAccounts();
        return;
      }
      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed)) throw new Error("El archivo guardado no contiene una lista de cuentas.");
      accounts = parsed.map(normalizeAccount);
      saveAccounts();
    } catch (error) {
      accounts = DEFAULT_ACCOUNTS.map(normalizeAccount);
      notify("No se pudieron cargar los datos locales; se muestran los valores iniciales.", true);
      console.error("Error al cargar los datos locales de cuentas.");
    }
  }

  function addField(parent, labelText, value, onInput, options = {}) {
    const label = document.createElement("label");
    label.className = "account-field";
    label.append(document.createTextNode(labelText));
    const control = document.createElement(options.multiline ? "textarea" : "input");
    if (!options.multiline) control.type = options.type || "text";
    control.value = value;
    control.maxLength = options.maxLength || 1000;
    control.placeholder = options.placeholder || "";
    control.autocomplete = "off";
    control.addEventListener(options.event || "input", () => onInput(control.value, control));
    label.append(control);
    parent.append(label);
    return control;
  }

  function createCard(account) {
    const article = document.createElement("article");
    article.className = "account-card";

    const header = document.createElement("div");
    header.className = "account-card-header";
    const title = document.createElement("h3");
    title.textContent = account.name || "Personalizada";
    const badge = document.createElement("span");
    badge.setAttribute("aria-live", "polite");
    const updateBadge = () => {
      const state = STATUS_OPTIONS.find((option) => option.value === account.status);
      badge.className = `account-status ${state.className}`;
      badge.textContent = state.label;
    };
    updateBadge();
    header.append(title, badge);
    article.append(header);

    const fields = document.createElement("div");
    fields.className = "account-card-fields";
    if (account.placeholder) {
      addField(fields, "Nombre del servicio", account.name, (value) => {
        account.name = value.slice(0, 100);
        title.textContent = account.name.trim() || "Personalizada";
        saveAccounts();
      }, { maxLength: 100, placeholder: "Personalizada" });
    }
    addField(fields, "Usuario o correo", account.username, (value) => {
      account.username = value.slice(0, 200);
      saveAccounts();
    }, { maxLength: 200 });

    const keyLabel = document.createElement("label");
    keyLabel.className = "account-field";
    keyLabel.append(document.createTextNode("Clave del servicio"));
    const keyControl = document.createElement("div");
    keyControl.className = "account-key-control";
    const keyInput = document.createElement("input");
    keyInput.type = "password";
    keyInput.autocomplete = "new-password";
    keyInput.placeholder = account.hasKey
      ? account.keyMasked ? `••••${account.keyMasked}` : "Clave guardada"
      : "Sin clave guardada";
    keyInput.setAttribute("aria-label", `Clave de ${account.name || "la cuenta personalizada"}`);
    const toggleKey = document.createElement("button");
    toggleKey.className = "accounts-button account-key-toggle";
    toggleKey.type = "button";
    toggleKey.textContent = "Mostrar";
    toggleKey.addEventListener("click", () => {
      const showKey = keyInput.type === "password";
      keyInput.type = showKey ? "text" : "password";
      toggleKey.textContent = showKey ? "Ocultar" : "Mostrar";
    });
    keyControl.append(keyInput, toggleKey);
    keyLabel.append(keyControl);
    fields.append(keyLabel);

    addField(fields, "Nota", account.note, (value) => {
      account.note = value.slice(0, 1000);
      saveAccounts();
    }, { multiline: true, maxLength: 1000, placeholder: "Ej.: 2FA activo, plan free" });

    if (account.placeholder) {
      const urlField = addField(fields, "URL", account.url, (value, control) => {
        try {
          account.url = normalizeUrl(value, true);
          control.value = account.url;
          updateLink();
          saveAccounts();
        } catch (error) {
          control.value = account.url;
          notify(error.message, true);
        }
      }, { type: "url", event: "change", maxLength: 2048, placeholder: "https://ejemplo.com" });
      urlField.maxLength = 2048;
    }

    const statusLabel = document.createElement("label");
    statusLabel.className = "account-field";
    statusLabel.append(document.createTextNode("Estado"));
    const statusSelect = document.createElement("select");
    statusSelect.className = "account-status-select";
    STATUS_OPTIONS.forEach((state) => {
      const option = document.createElement("option");
      option.value = state.value;
      option.textContent = state.label;
      statusSelect.append(option);
    });
    statusSelect.value = account.status;
    statusSelect.addEventListener("change", () => {
      account.status = statusSelect.value;
      updateBadge();
      saveAccounts();
    });
    statusLabel.append(statusSelect);
    fields.append(statusLabel);

    const saveFeedback = document.createElement("p");
    saveFeedback.className = "account-save-message";
    saveFeedback.setAttribute("role", "status");
    saveFeedback.setAttribute("aria-live", "polite");
    const saveButton = document.createElement("button");
    saveButton.className = "accounts-button";
    saveButton.type = "button";
    saveButton.textContent = "Guardar";
    saveButton.addEventListener("click", async () => {
      if (!account.name.trim()) {
        saveFeedback.textContent = "Escribe el nombre del servicio antes de guardar.";
        saveFeedback.classList.add("is-error");
        return;
      }

      const key = keyInput.value;
      saveButton.disabled = true;
      keyInput.disabled = true;
      saveFeedback.classList.remove("is-error");
      saveFeedback.textContent = "Guardando...";
      try {
        const response = await accountsApiFetch("/api/cuentas", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            servicio: account.name,
            usuario: account.username,
            key,
            nota: account.note,
            estado: account.status,
          }),
        });
        if (!response.ok) throw new Error("No se pudo guardar la cuenta.");

        if (key.length > 0) {
          account.hasKey = true;
          account.keyMasked = key.length > 4 ? key.slice(-4) : "";
        }
        serviciosRegistrados.add(account.name.trim());
        renderRequiredServices();
        keyInput.value = "";
        keyInput.placeholder = account.hasKey
          ? account.keyMasked ? `••••${account.keyMasked}` : "Clave guardada"
          : "Sin clave guardada";
        saveAccounts();
        saveFeedback.textContent = "✅ Guardado";
      } catch (error) {
        saveFeedback.classList.add("is-error");
        saveFeedback.textContent = "No se pudo guardar. Revisa la conexión e inténtalo de nuevo.";
        console.error("Error al guardar una cuenta en el backend.");
      } finally {
        saveButton.disabled = false;
        keyInput.disabled = false;
      }
    });
    fields.append(saveButton, saveFeedback);

    const openLink = document.createElement("a");
    openLink.className = "account-open";
    openLink.textContent = "Abrir";
    openLink.target = "_blank";
    openLink.rel = "noopener";
    openLink.addEventListener("click", (event) => {
      if (!account.url) event.preventDefault();
    });
    function updateLink() {
      if (account.url) {
        openLink.href = account.url;
        openLink.removeAttribute("aria-disabled");
        openLink.tabIndex = 0;
      } else {
        openLink.removeAttribute("href");
        openLink.setAttribute("aria-disabled", "true");
        openLink.tabIndex = -1;
      }
    }
    updateLink();
    fields.append(openLink);
    article.append(fields);
    return article;
  }

  function renderAccounts() {
    const query = search.value.trim().toLocaleLowerCase();
    groups.replaceChildren();
    let visibleCount = 0;
    CATEGORIES.forEach((category) => {
      const matches = accounts.filter((account) => account.category === category &&
        `${account.name || "Personalizada"} ${category}`.toLocaleLowerCase().includes(query));
      if (!matches.length) return;
      visibleCount += matches.length;
      const section = document.createElement("section");
      section.className = "account-category";
      const heading = document.createElement("h2");
      heading.textContent = category;
      const grid = document.createElement("div");
      grid.className = "account-grid";
      matches.forEach((account) => grid.append(createCard(account)));
      section.append(heading, grid);
      groups.append(section);
    });
    emptyMessage.hidden = visibleCount > 0;
  }

  function renderRequiredServices() {
    const registeredNames = new Set(
      [...serviciosRegistrados].map((name) => name.trim().toLocaleLowerCase()),
    );
    const missing = SERVICIOS_OBLIGATORIOS.filter(
      (service) => !registeredNames.has(service.toLocaleLowerCase()),
    );

    requiredSummary.textContent =
      `${SERVICIOS_OBLIGATORIOS.length - missing.length} de ${SERVICIOS_OBLIGATORIOS.length} registradas`;
    requiredList.replaceChildren();

    if (missing.length === 0) {
      const item = document.createElement("li");
      item.textContent = "Todas las cuentas obligatorias están registradas.";
      requiredList.append(item);
      return;
    }

    missing.forEach((service) => {
      const item = document.createElement("li");
      const name = document.createElement("span");
      name.textContent = service;
      const registerButton = document.createElement("button");
      registerButton.className = "accounts-button";
      registerButton.type = "button";
      registerButton.textContent = "Registrar";
      registerButton.addEventListener("click", () => {
        const nameInput = form.elements.namedItem("name");
        nameInput.value = service;
        form.scrollIntoView({ behavior: "smooth", block: "start" });
        nameInput.focus({ preventScroll: true });
      });
      item.append(name, registerButton);
      requiredList.append(item);
    });
  }

  async function loadBackendAccounts() {
    try {
      const response = await accountsApiFetch("/api/cuentas", { cache: "no-store" });
      if (!response.ok) throw new Error("No se pudo cargar el backend.");
      const records = await response.json();
      if (!Array.isArray(records)) throw new Error("Respuesta del backend no válida.");

      records.forEach((record) => {
        if (!record || typeof record.servicio !== "string" || !record.servicio.trim()) {
          throw new Error("Registro del backend no válido.");
        }
        let account = accounts.find((item) => item.name === record.servicio);
        if (!account) {
          account = normalizeAccount({
            id: makeId(),
            category: "Dominio/otros",
            name: record.servicio,
            url: "",
            status: "pending",
            username: "",
            note: "",
            placeholder: true,
          });
          accounts.push(account);
        }
        account.username = typeof record.usuario === "string" ? record.usuario : "";
        account.note = typeof record.nota === "string" ? record.nota : "";
        if (STATUS_OPTIONS.some((option) => option.value === record.estado)) {
          account.status = record.estado;
        }
        account.hasKey = record.hasKey === true;
        account.keyMasked = account.hasKey && typeof record.keyMasked === "string"
          ? record.keyMasked.slice(-4)
          : "";
      });

      serviciosRegistrados = new Set(records.map((record) => record.servicio.trim()));
      const cached = saveAccounts();
      renderAccounts();
      renderRequiredServices();
      notify(
        cached ? "Cuentas cargadas desde MongoDB." : "Cuentas cargadas; no se pudo actualizar la caché local.",
        !cached,
      );
    } catch (error) {
      requiredSummary.textContent = "No se pudieron verificar las cuentas obligatorias.";
      requiredList.replaceChildren();
      notify("No se pudieron cargar las cuentas desde MongoDB. Se muestra la caché local.", true);
      console.error("Error al cargar las cuentas desde el backend.");
    }
  }

  search.addEventListener("input", renderAccounts);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(form);
    try {
      const account = normalizeAccount({
        id: makeId(),
        category: data.get("category"),
        name: data.get("name"),
        url: data.get("url"),
        username: data.get("username"),
        note: data.get("note"),
        status: "pending",
        placeholder: false,
      });
      accounts.push(account);
      if (!saveAccounts("Cuenta añadida; pulsa Guardar en su tarjeta para sincronizarla.")) {
        accounts.pop();
        return;
      }
      form.reset();
      renderAccounts();
    } catch (error) {
      notify(error.message, true);
    }
  });

  document.querySelector("#export-accounts").addEventListener("click", () => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === null) throw new Error("No hay datos guardados para exportar.");
      const safeAccounts = JSON.parse(saved).map(normalizeAccount).map(cacheRecord);
      const url = URL.createObjectURL(new Blob([JSON.stringify(safeAccounts, null, 2)], {
        type: "application/json",
      }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "cuentas.json";
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify("Archivo cuentas.json descargado.");
    } catch (error) {
      notify("No se pudo exportar el archivo JSON.", true);
      console.error("Error al exportar las cuentas.");
    }
  });

  document.querySelector("#choose-import").addEventListener("click", () => importInput.click());
  importInput.addEventListener("change", () => {
    const file = importInput.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (!Array.isArray(parsed)) throw new Error("El JSON debe contener una lista de cuentas.");
        const imported = parsed.map(normalizeAccount);
        if (!window.confirm("Importar reemplazará la caché local. Las claves del backend no cambiarán. ¿Continuar?")) return;
        const previous = accounts;
        accounts = imported;
        if (!saveAccounts("Datos locales importados. Las claves permanecen en el backend.")) {
          accounts = previous;
          return;
        }
        renderAccounts();
      } catch (error) {
        notify("No se pudo importar el JSON. Verifica el archivo y sus campos.", true);
        console.error("Error al importar las cuentas.");
      } finally {
        importInput.value = "";
      }
    };
    reader.onerror = () => {
      notify("No se pudo leer el archivo seleccionado.", true);
      importInput.value = "";
    };
    reader.readAsText(file);
  });

  loadAccounts();
  renderAccounts();
  if (localStorage.getItem("token")) {
    accountsLoginNotice.hidden = true;
    loadBackendAccounts();
  } else {
    accountsLoginNotice.hidden = false;
    requiredSummary.textContent = "Inicia sesión para verificar las cuentas obligatorias.";
    requiredList.replaceChildren();
  }
})();
