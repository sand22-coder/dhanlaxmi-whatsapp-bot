const loginForm = document.getElementById("loginForm");

const loginMessage = document.getElementById("loginMessage");


loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();


  const username = document
    .getElementById("username")
    .value
    .trim();


  const password = document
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
          username: username,
          password: password,
        }),
      }
    );


    const data = await response.json();


    if (data.success) {
      localStorage.setItem(
        "adminToken",
        data.token
      );


      window.location.replace("/admin");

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

});