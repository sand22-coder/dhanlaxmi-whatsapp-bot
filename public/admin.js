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
        
        <td>
  <select class="status-select" data-id="${application.id}">
    <option value="pending"
      ${application.status === "pending" ? "selected" : ""}>
      Pending
    </option>

    <option value="completed"
      ${application.status === "completed" ? "selected" : ""}>
      Completed
    </option>

    <option value="rejected" 
    ${application.status === "rejected" ? "selected" : ""}>
      Rejected
    </option>

  </select>

  <button
    class="update-status-btn"
    data-id="${application.id}">
    Update
  </button>
</td>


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

//update-status-btn

document.addEventListener("click", async (event) => {
  if (!event.target.classList.contains("update-status-btn")) {
    return;
  }

  const id = event.target.dataset.id;

  const select = document.querySelector(
    `.status-select[data-id="${id}"]`
  );

  const status = select.value;

  try {
    const response = await fetch(
      `/api/applications/${id}/status`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          status: status,
        }),
      }
    );

    const data = await response.json();

    if (data.success) {
      alert("Status successfully updated!");
    } else {
      alert(data.message);
    }

  } catch (error) {
    console.error(error);
    alert("Status update failed!");
  }
});


//STATUS PENDING TO COMPLETE PROCESS

async function updateStatus(id, status) {
  try {
    const response = await fetch(
      `/api/applications/${id}/status`,
      {
        method: "PUT",

        headers: {
          "Content-Type": "application/json",
        },

        body: JSON.stringify({
          status: status,
        }),
      }
    );

    const result = await response.json();

    if (!response.ok) {
      alert(result.error || "Status update failed");
      return;
    }

    alert("Status successfully updated");

  } catch (error) {
    console.error("STATUS UPDATE ERROR:", error);

    alert("Status update नहीं हो सका");
  }
}