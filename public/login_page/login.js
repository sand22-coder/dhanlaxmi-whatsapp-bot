const loginForm =
  document.getElementById("loginForm");

const loginMessage =
  document.getElementById("loginMessage");


loginForm.addEventListener(
  "submit",
  async (event) => {
    event.preventDefault();

    const username =
      document
        .getElementById("username")
        .value
        .trim();

    const password =
      document
        .getElementById("password")
        .value;

    loginMessage.textContent =
      "Login हो रहा है...";

    try {
      const response = await fetch(
        "/api/admin/login",
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
          },

          body: JSON.stringify({
            username,
            password,
          }),
        }
      );

      const data = await response.json();

      if (!data.success) {
        loginMessage.textContent =
          data.message || "Login failed";

        return;
      }

      localStorage.setItem(
        "adminToken",
        data.token
      );

      window.location.href = "/admin";

    } catch (error) {
      console.error("LOGIN ERROR:", error);

      loginMessage.textContent =
        "Login करने में error आया।";
    }
  }
);