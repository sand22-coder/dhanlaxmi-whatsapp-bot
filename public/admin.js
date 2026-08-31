async function loadApplications() {
  try {
    const response = await fetch("/api/applications");

    const applications = await response.json();

    const tableBody = document.getElementById("applicationsBody");
    const loading = document.getElementById("loading");

    tableBody.innerHTML = "";

    applications.forEach((application) => {
      const row = document.createElement("tr");

      row.innerHTML = `
        <td>${application.id}</td>
        <td>${application.name}</td>
        <td>${application.whatsapp_number}</td>
        <td>${application.category}</td>
        <td>${application.service}</td>
        <td>${application.address}</td>
        <td>${application.status}</td>
        <td>${application.created_at}</td>
      `;

      tableBody.appendChild(row);
    });

    loading.style.display = "none";

  } catch (error) {
    console.error("APPLICATION LOAD ERROR:", error);

    document.getElementById("loading").textContent =
      "Applications load नहीं हो सकीं।";
  }
}

loadApplications();