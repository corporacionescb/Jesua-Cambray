const loginForm = document.querySelector("#admin-login-form");
const loginMessage = document.querySelector("#admin-login-message");

if (loginForm) {
  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const formData = new FormData(loginForm);
    const submitButton = loginForm.querySelector("button[type='submit']");
    submitButton.disabled = true;
    loginMessage.textContent = "Iniciando sesión...";

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: formData.get("email"),
          password: formData.get("password"),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "No se pudo iniciar sesión.");
      if (!data.token || !data.user || data.user.role !== "admin") {
        loginMessage.textContent = "La cuenta no tiene permisos de administrador.";
        return;
      }

      localStorage.setItem("token", data.token);
      localStorage.setItem("user", JSON.stringify(data.user));
      window.location.assign("./index.html");
    } catch (error) {
      loginMessage.textContent = error.message || "No se pudo iniciar sesión.";
    } finally {
      submitButton.disabled = false;
    }
  });
}

const sessionEmail = document.querySelector("#admin-session-email");
if (sessionEmail) {
  let user;
  try {
    user = JSON.parse(localStorage.getItem("user") || "null");
  } catch {
    user = null;
  }

  const token = localStorage.getItem("token");
  if (!token || !user || user.role !== "admin" || typeof user.email !== "string") {
    window.location.replace("./login.html");
  } else {
    sessionEmail.textContent = user.email;
    document.querySelector("#admin-logout").addEventListener("click", () => {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      window.location.assign("./login.html");
    });
  }
}
