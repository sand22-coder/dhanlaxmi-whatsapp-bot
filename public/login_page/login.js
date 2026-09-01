const loginForm = document.getElementById("loginForm");

const adminToken =
  localStorage.getItem("adminToken");


if (adminToken !== "admin_logged_in") {

  window.location.href =
    "/login/login.html";

}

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


    if (!username || !password) {

      loginMessage.textContent =
        "Username और Password भरें।";

      return;
    }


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


      if (data.success) {

  localStorage.setItem(
    "adminToken",
    data.token
  );

  loginMessage.textContent =
    "Login successful!";

  window.location.href = "/admin.html";

} else {

        loginMessage.textContent =
          data.message || "Login failed";

      }

    } catch (error) {

      console.error(
        "LOGIN ERROR:",
        error
      );

      loginMessage.textContent =
        "Server से connection नहीं हो सका।";

    }

  }
);