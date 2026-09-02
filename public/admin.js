let allApplications = [];

let currentPage = 1;
const rowsPerPage = 10;

let filteredApplications = [];



const adminToken =
  localStorage.getItem("adminToken");

if (adminToken !== "admin_logged_in") {
  window.location.href = "/login";
}



//Logout Function
async function logoutAdmin() {
  const confirmed = confirm(
    "क्या आप Logout करना चाहते हैं?"
  );

  if (!confirmed) {
    return;
  }

  try {
    await fetch("/api/admin/logout", {
      method: "POST",
      headers: {
        "x-admin-token": adminToken,
      },
    });
  } catch (error) {
    console.error("LOGOUT ERROR:", error);
  }

  localStorage.removeItem("adminToken");

  window.location.replace("/login");
}




// सभी applications load करना
async function loadApplications() {
  try {

    const response = await fetch("/api/applications", {
      headers: {
      "x-admin-token": adminToken,
      },
    });

    const applications = await response.json();

    allApplications = applications;

    updateDashboard(applications);

    filteredApplications = applications;

    applyFilters();

    const loading = document.getElementById("loading");

    if (loading) {
      loading.style.display = "none";
    }
  } catch (error) {
    console.error("APPLICATION LOAD ERROR:", error);

    const loading = document.getElementById("loading");

if (loading) {
  loading.style.display = "block";

  loading.innerHTML = `
    <div>
      Applications load नहीं हो सकीं।
      <br><br>
      <button onclick="loadApplications()">
        Retry
      </button>
    </div>
  `;
}
  }
}

// Table में applications दिखाना
function renderApplications(applications) {
  const tableBody = document.getElementById("applicationsBody");

  const noResults = document.getElementById("noResults");

  tableBody.innerHTML = "";

  // Current page के हिसाब से rows निकालना
  const startIndex = (currentPage - 1) * rowsPerPage;
  const endIndex = startIndex + rowsPerPage;

  const applicationsToShow = applications.slice(startIndex, endIndex);

  if (applications.length === 0) {
  noResults.style.display = "block";
  noResults.textContent = "अभी कोई application उपलब्ध नहीं है।";
} else {
  noResults.style.display = "none";
}

  applicationsToShow.forEach((application) => {
    const row = document.createElement("tr");

    row.innerHTML = `
      <td>
        <input
          type="checkbox"
          class="application-checkbox"
          value="${application.id}"
        >
      </td>

      <td>${application.id}</td>

      <td>${application.name}</td>

      <td>${application.whatsapp_number}</td>

      <td>${application.category}</td>

      <td>${application.service}</td>

      <td>${application.address}</td>

      <td>
        <select
          class="status-select"
          data-id="${application.id}"
        >
          <option value="pending"
            ${application.status === "pending" ? "selected" : ""}>
            Pending
          </option>

          <option value="approved"
            ${application.status === "approved" ? "selected" : ""}>
            Approved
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
          data-id="${application.id}"
        >
          Update
        </button>
      </td>

      <td>${application.created_at}</td>

      <td>
  <button
    onclick="viewApplication(${application.id})"
  >
     View
  </button>

  <button
    onclick="deleteApplication(${application.id})"
  >
     Delete
  </button>
</td>
    `;

    tableBody.appendChild(row);
  });

  updatePagination(applications);

  renderMobileApplications(applications);
}




function renderMobileApplications(applications) {
  const mobileContainer = document.getElementById("mobileApplications");

  mobileContainer.innerHTML = "";

  const startIndex = (currentPage - 1) * rowsPerPage;

  const endIndex = startIndex + rowsPerPage;

  const applicationsToShow = applications.slice(startIndex, endIndex);

  applicationsToShow.forEach((application) => {
    const card = document.createElement("div");

    card.className = "application-card";

    card.innerHTML = `
      <div class="application-card-header">
        <strong>${application.name}</strong>

        <span>
          ${application.status}
        </span>
      </div>

      <div class="application-card-body">

        <p>
          <strong>WhatsApp:</strong>
          ${application.whatsapp_number}
        </p>

        <p>
          <strong>Category:</strong>
          ${application.category}
        </p>

        <p>
          <strong>Service:</strong>
          ${application.service}
        </p>

        <p>
          <strong>Date:</strong>
          ${application.created_at}
        </p>

      </div>



      <div class="application-card-status">

  <label>Status:</label>

  <select
    class="mobile-status-select"
    data-id="${application.id}"
  >
    <option
      value="pending"
      ${application.status === "pending" ? "selected" : ""}
    >
      Pending
    </option>

    <option
      value="approved"
      ${application.status === "approved" ? "selected" : ""}
    >
      Approved
    </option>

    <option
      value="completed"
      ${application.status === "completed" ? "selected" : ""}
    >
      Completed
    </option>

    <option
      value="rejected"
      ${application.status === "rejected" ? "selected" : ""}
    >
      Rejected
    </option>
  </select>

  <button
    class="mobile-update-status-btn"
    data-id="${application.id}"
  >
    Update Status
  </button>

</div>




      <div class="application-card-actions">

  <button
    onclick="viewApplication(${application.id})"
  >
     View
  </button>

  <button
    onclick="deleteApplication(${application.id})"
  >
    Delete
  </button>

</div>
    `;

    mobileContainer.appendChild(card);
  });
}

function viewApplication(id) {
  const application = allApplications.find(
    (application) => application.id === id,
  );

  if (!application) {
    alert("Application नहीं मिली");
    return;
  }

  const details = document.getElementById("applicationDetails");

  details.innerHTML = `
    <p><strong>ID:</strong> ${application.id}</p>

    <p><strong>Name:</strong> ${application.name}</p>

    <p>
      <strong>WhatsApp Number:</strong>
      ${application.whatsapp_number}
    </p>

    <p><strong>Category:</strong> ${application.category}</p>

    <p><strong>Service:</strong> ${application.service}</p>

    <p><strong>Address:</strong> ${application.address}</p>

    <p><strong>Status:</strong> ${application.status}</p>

    <p>
      <strong>Date:</strong>
      ${application.created_at}
    </p>
  `;

  document.getElementById("applicationModal").style.display = "flex";
}

function closeApplicationModal() {
  document.getElementById("applicationModal").style.display = "none";
}

window.addEventListener("click", (event) => {
  const modal = document.getElementById("applicationModal");

  if (event.target === modal) {
    closeApplicationModal();
  }
});

function updatePagination(applications) {
  const totalPages = Math.ceil(applications.length / rowsPerPage);

  const pageInfo = document.getElementById("pageInfo");
  const prevPage = document.getElementById("prevPage");
  const nextPage = document.getElementById("nextPage");

  if (totalPages === 0) {
    pageInfo.textContent = "No Applications";
    prevPage.disabled = true;
    nextPage.disabled = true;
    return;
  }

  pageInfo.textContent = `Page ${currentPage} of ${totalPages}`;

  prevPage.disabled = currentPage === 1;

  nextPage.disabled = currentPage === totalPages;
}

document.getElementById("prevPage").addEventListener("click", () => {
  if (currentPage > 1) {
    currentPage--;

    renderApplications(filteredApplications);
  }
});

document.getElementById("nextPage").addEventListener("click", () => {
  const totalPages = Math.ceil(filteredApplications.length / rowsPerPage);

  if (currentPage < totalPages) {
    currentPage++;

    renderApplications(filteredApplications);
  }
});




function updateDashboard(applications) {
  const total = applications.length;

  const pending = applications.filter(
    (application) => application.status === "pending",
  ).length;

  const approved = applications.filter(
    (application) => application.status === "approved",
  ).length;

  const completed = applications.filter(
    (application) => application.status === "completed",
  ).length;

  const rejected = applications.filter(
    (application) => application.status === "rejected",
  ).length;

  document.getElementById("totalApplications").textContent = total;

  document.getElementById("pendingApplications").textContent = pending;

  document.getElementById("approvedApplications").textContent = approved;

  document.getElementById("completedApplications").textContent = completed;

  document.getElementById("rejectedApplications").textContent = rejected;
}

// Search feature
const searchInput = document.getElementById("searchInput");
const statusFilter = document.getElementById("statusFilter");
const dateFilter = document.getElementById("dateFilter");
const fromDate = document.getElementById("fromDate");
const toDate = document.getElementById("toDate");
const sortFilter = document.getElementById("sortFilter");

function applyFilters(resetPage = true) {
  const searchText = searchInput.value.toLowerCase().trim();
  const selectedStatus = statusFilter.value;
  const selectedDate = dateFilter.value;

  const fromDateValue = fromDate.value;
  const toDateValue = toDate.value;

  const now = new Date();

  filteredApplications = allApplications.filter((application) => {
    const applicationDate = new Date(application.created_at);

    // Search Filter
    const matchesSearch =
      application.name.toLowerCase().includes(searchText) ||
      application.whatsapp_number.includes(searchText) ||
      application.service.toLowerCase().includes(searchText);

    // Status Filter
    const matchesStatus =
      selectedStatus === "all" || application.status === selectedStatus;

    // Default Date Filter
    let matchesDate = true;

    if (selectedDate === "today") {
      matchesDate =
        applicationDate.getFullYear() === now.getFullYear() &&
        applicationDate.getMonth() === now.getMonth() &&
        applicationDate.getDate() === now.getDate();
    }

    if (selectedDate === "7") {
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(now.getDate() - 7);

      matchesDate = applicationDate >= sevenDaysAgo;
    }

    if (selectedDate === "30") {
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(now.getDate() - 30);

      matchesDate = applicationDate >= thirtyDaysAgo;
    }

    // Custom From Date Filter
    let matchesFromDate = true;

    if (fromDateValue) {
      const from = new Date(fromDateValue);
      from.setHours(0, 0, 0, 0);

      matchesFromDate = applicationDate >= from;
    }

    // Custom To Date Filter
    let matchesToDate = true;

    if (toDateValue) {
      const to = new Date(toDateValue);
      to.setHours(23, 59, 59, 999);

      matchesToDate = applicationDate <= to;
    }

    return (
      matchesSearch &&
      matchesStatus &&
      matchesDate &&
      matchesFromDate &&
      matchesToDate
    );
  });

  const selectedSort = sortFilter.value;

  if (selectedSort === "newest") {
    filteredApplications.sort(
      (a, b) => new Date(b.created_at) - new Date(a.created_at),
    );
  }

  if (selectedSort === "oldest") {
    filteredApplications.sort(
      (a, b) => new Date(a.created_at) - new Date(b.created_at),
    );
  }

  if (selectedSort === "name-az") {
    filteredApplications.sort((a, b) => a.name.localeCompare(b.name));
  }

  if (selectedSort === "name-za") {
    filteredApplications.sort((a, b) => b.name.localeCompare(a.name));
  }

  if (resetPage) {
    currentPage = 1;
  }

  renderApplications(filteredApplications);
}

function clearDateRange() {
  fromDate.value = "";
  toDate.value = "";

  applyFilters(false);
}

// Search करते समय filter apply
searchInput.addEventListener("input", applyFilters);

// Status बदलने पर filter apply
statusFilter.addEventListener("change", applyFilters);

// date बदलने पर filter apply
dateFilter.addEventListener("change", applyFilters);

// from date बदलने पर filter apply
fromDate.addEventListener("change", applyFilters);

// to date बदलने पर filter apply
toDate.addEventListener("change", applyFilters);

// sort filter बदलने पर filter apply
sortFilter.addEventListener("change", applyFilters);

// पुराने applications delete करना
async function deleteOldApplications(days) {
  const confirmed = confirm(
    `क्या आप ${days} दिन से पुराने सभी applications को delete करना चाहते हैं?`,
  );

  if (!confirmed) {
    return;
  }

  try {
    const response = await fetch(`/api/applications/delete-old/${days}`, {
  method: "DELETE",

  headers: {
    "x-admin-token": adminToken,
  },
});
    const result = await response.json();

    if (!response.ok) {
      alert(result.message || "Old applications delete नहीं हो सकीं");
      return;
    }

    alert(result.message);

    loadApplications();
  } catch (error) {
    console.error("OLD APPLICATIONS DELETE ERROR:", error);

    alert("पुराने applications delete करने में error आया");
  }
}




// Single application delete
async function deleteApplication(id) {
  const confirmed = confirm(
    "क्या आप सच में इस application को delete करना चाहते हैं?",
  );

  if (!confirmed) {
    return;
  }

  try {
    const response = await fetch(`/api/applications/${id}`, {
  method: "DELETE",

  headers: {
    "x-admin-token": adminToken,
  },
});

    const result = await response.json();

    if (!response.ok) {
      alert(result.message || "Application delete नहीं हो सकी");
      return;
    }

    alert("Application successfully deleted");

    loadApplications();
  } catch (error) {
    console.error("DELETE ERROR:", error);

    alert("Application delete करने में error आया");
  }
}



// Multiple applications delete
async function deleteSelectedApplications() {
  const checkboxes = document.querySelectorAll(".application-checkbox:checked");

  const ids = Array.from(checkboxes).map((checkbox) => Number(checkbox.value));

  if (ids.length === 0) {
    alert("पहले कम से कम एक application select करें");
    return;
  }

  const confirmed = confirm(
    `क्या आप ${ids.length} selected applications delete करना चाहते हैं?`,
  );

  if (!confirmed) {
    return;
  }

  try {
    const response = await fetch("/api/applications/delete-selected", {
      method: "DELETE",

      headers: {
  "Content-Type": "application/json",
  "x-admin-token": adminToken,
},

      body: JSON.stringify({ ids }),
    });

    const result = await response.json();

    if (!response.ok) {
      alert(result.message || "Applications delete नहीं हो सकीं");
      return;
    }

    alert(result.message);

    loadApplications();
  } catch (error) {
    console.error("MULTIPLE DELETE ERROR:", error);

    alert("Applications delete करने में error आया");
  }
}

// Status update
document.addEventListener("click", async (event) => {
  if (!event.target.classList.contains("update-status-btn")) {
    return;
  }

  const id = event.target.dataset.id;

  const select = document.querySelector(`.status-select[data-id="${id}"]`);

  const status = select.value;

  try {
    const response = await fetch(`/api/applications/${id}/status`, {
      method: "PUT",

      headers: {
        "Content-Type": "application/json",
        "x-admin-token": adminToken,

      },

      body: JSON.stringify({
        status: status,
      }),
    });

    const data = await response.json();

    if (data.success) {
      alert("Status successfully updated!");

      loadApplications();
    } else {
      alert(data.message || "Status update failed");
    }
  } catch (error) {
    console.error("STATUS UPDATE ERROR:", error);

    alert("Status update failed!");
  }
});




async function updateApplicationStatus(id, status) {
  try {
    const response = await fetch(`/api/applications/${id}/status`, {
      method: "PUT",

      headers: {
        "Content-Type": "application/json",
        "x-admin-token": adminToken,

      },

      body: JSON.stringify({
        status: status,
      }),
    });

    const data = await response.json();

    if (data.success) {
      alert("Status successfully updated!");

      loadApplications();
    } else {
      alert(data.message || "Status update failed");
    }
  } catch (error) {
    console.error("STATUS UPDATE ERROR:", error);

    alert("Status update failed!");
  }
}

document.addEventListener("click", (event) => {
  if (event.target.classList.contains("mobile-update-status-btn")) {
    const id = event.target.dataset.id;

    const select = document.querySelector(
      `.mobile-status-select[data-id="${id}"]`,
    );

    const status = select.value;

    updateApplicationStatus(id, status);
  }
});

// सबसे अंत में applications load करें
loadApplications();

// हर 30 seconds में auto refresh
setInterval(() => {
  loadApplications();
}, 30000);



// ================================
// CHANGE PASSWORD MODAL
// ================================

function openChangePasswordModal() {
  const modal = document.getElementById(
    "changePasswordModal"
  );

  modal.style.display = "flex";
}


function closeChangePasswordModal() {
  const modal = document.getElementById(
    "changePasswordModal"
  );

  modal.style.display = "none";

  document
    .getElementById("changePasswordForm")
    .reset();

  document.getElementById(
    "changePasswordMessage"
  ).textContent = "";
}


// ================================
// CHANGE PASSWORD FORM
// ================================

const changePasswordForm = document.getElementById(
  "changePasswordForm"
);

if (changePasswordForm) {

  changePasswordForm.addEventListener(
    "submit",
    async (event) => {

      event.preventDefault();

      const currentPassword =
        document
          .getElementById("currentPassword")
          .value;

      const newPassword =
        document
          .getElementById("newPassword")
          .value;

      const confirmPassword =
        document
          .getElementById("confirmPassword")
          .value;

      const message = document.getElementById(
        "changePasswordMessage"
      );


      // New password match check
      if (newPassword !== confirmPassword) {

        message.textContent =
          "New Password और Confirm Password match नहीं कर रहे हैं।";

        return;
      }


      // Empty password check
      if (!currentPassword || !newPassword) {

        message.textContent =
          "सभी password fields भरें।";

        return;
      }


      message.textContent =
        "Password बदल रहा है...";


      try {

        const response = await fetch(
          "/api/admin/change-password",
          {
            method: "PUT",

            headers: {
              "Content-Type": "application/json",
              "x-admin-token": adminToken,

            },

            body: JSON.stringify({
              currentPassword,
              newPassword,
            }),
          }
        );


        const data = await response.json();


        if (data.success) {

          message.textContent =
            "Password successfully changed!";

          document
            .getElementById("changePasswordForm")
            .reset();


          // 2 seconds बाद modal बंद
          setTimeout(() => {

            closeChangePasswordModal();

          }, 2000);

        } else {

          message.textContent =
            data.message || "Password change failed";

        }

      } catch (error) {

        console.error(
          "CHANGE PASSWORD ERROR:",
          error
        );

        message.textContent =
          "Password बदलने में error आया।";

      }

    }
  );

}

// let allApplications = [];

// async function loadApplications() {
//   try {
//     const response = await fetch("/api/applications");

//     const applications = await response.json();

//     allApplications = applications;

//     const tableBody = document.getElementById("applicationsBody");
//     const loading = document.getElementById("loading");

//     tableBody.innerHTML = "";

//     function renderApplications(applications) {
//   const tableBody = document.getElementById("applicationsBody");

//   tableBody.innerHTML = "";

//   applications.forEach((application) => {
//     const row = document.createElement("tr");

//     row.innerHTML = `
//       <td>
//         <input
//           type="checkbox"
//           class="application-checkbox"
//           value="${application.id}"
//         >
//       </td>

//       <td>${application.id}</td>
//       <td>${application.name}</td>
//       <td>${application.whatsapp_number}</td>
//       <td>${application.category}</td>
//       <td>${application.service}</td>
//       <td>${application.address}</td>

//       <td>
//         <select class="status-select" data-id="${application.id}">
//           <option value="pending"
//             ${application.status === "pending" ? "selected" : ""}>
//             Pending
//           </option>

//           <option value="approved"
//             ${application.status === "approved" ? "selected" : ""}>
//             Approved
//           </option>

//           <option value="completed"
//             ${application.status === "completed" ? "selected" : ""}>
//             Completed
//           </option>

//           <option value="rejected"
//             ${application.status === "rejected" ? "selected" : ""}>
//             Rejected
//           </option>
//         </select>

//         <button
//           class="update-status-btn"
//           data-id="${application.id}">
//           Update
//         </button>
//       </td>

//       <td>${application.created_at}</td>

//       <td>
//         <button onclick="deleteApplication(${application.id})">
//            Delete
//         </button>
//       </td>
//     `;

//     tableBody.appendChild(row);
//   });
// }
//     loading.style.display = "none";

//   } catch (error) {
//     console.error("APPLICATION LOAD ERROR:", error);

//     document.getElementById("loading").textContent =
//       "Applications load नहीं हो सकीं।";
//   }
// }

// document
//   .getElementById("searchInput")
//   .addEventListener("input", function () {
//     const searchText = this.value.toLowerCase().trim();

//     const filteredApplications = allApplications.filter(
//       (application) =>
//         application.name.toLowerCase().includes(searchText) ||
//         application.whatsapp_number.includes(searchText) ||
//         application.service.toLowerCase().includes(searchText)
//     );

//     renderApplications(filteredApplications);
//   });

// loadApplications();

// // days bas delete api

// async function deleteOldApplications(days) {
//   const confirmed = confirm(
//     `क्या आप ${days} दिन से पुराने सभी applications को delete करना चाहते हैं?`
//   );

//   if (!confirmed) {
//     return;
//   }

//   try {
//     const response = await fetch(
//       `/api/applications/delete-old/${days}`,
//       {
//         method: "DELETE",
//       }
//     );

//     const result = await response.json();

//     if (!response.ok) {
//       alert(result.message || "Old applications delete नहीं हो सकीं");
//       return;
//     }

//     alert(result.message);

//     // Database से नई list दोबारा load करें
//     loadApplications();

//   } catch (error) {
//     console.error("OLD APPLICATIONS DELETE ERROR:", error);

//     alert("पुराने applications delete करने में error आया");
//   }
// }

// //Delete function

// async function deleteApplication(id) {
//   const confirmed = confirm(
//     "क्या आप सच में इस application को delete करना चाहते हैं?"
//   );

//   if (!confirmed) {
//     return;
//   }

//   try {
//     const response = await fetch(
//       `/api/applications/${id}`,
//       {
//         method: "DELETE",
//       }
//     );

//     const result = await response.json();

//     if (!response.ok) {
//       alert(result.message || "Application delete नहीं हो सकी");
//       return;
//     }

//     alert("Application successfully deleted");

//     // नई list database से दोबारा load करें
//     loadApplications();

//   } catch (error) {
//     console.error("DELETE ERROR:", error);

//     alert("Application delete करने में error आया");
//   }
// }

// //DELETE SELECTED APPLICATIONS

// async function deleteSelectedApplications() {
//   const checkboxes = document.querySelectorAll(
//     ".application-checkbox:checked"
//   );

//   const ids = Array.from(checkboxes).map(
//     (checkbox) => Number(checkbox.value)
//   );

//   if (ids.length === 0) {
//     alert("पहले कम से कम एक application select करें");
//     return;
//   }

//   const confirmed = confirm(
//     `क्या आप ${ids.length} selected applications delete करना चाहते हैं?`
//   );

//   if (!confirmed) {
//     return;
//   }

//   try {
//     const response = await fetch(
//       "/api/applications/delete-selected",
//       {
//         method: "DELETE",
//         headers: {
//           "Content-Type": "application/json",
//         },
//         body: JSON.stringify({ ids }),
//       }
//     );

//     const result = await response.json();

//     if (!response.ok) {
//       alert(result.message || "Applications delete नहीं हो सकीं");
//       return;
//     }

//     alert(result.message);

//     loadApplications();

//   } catch (error) {
//     console.error("MULTIPLE DELETE ERROR:", error);

//     alert("Applications delete करने में error आया");
//   }
// }

// //update-status-btn

// document.addEventListener("click", async (event) => {
//   if (!event.target.classList.contains("update-status-btn")) {
//     return;
//   }

//   const id = event.target.dataset.id;

//   const select = document.querySelector(
//     `.status-select[data-id="${id}"]`
//   );

//   const status = select.value;

//   try {
//     const response = await fetch(
//       `/api/applications/${id}/status`,
//       {
//         method: "PUT",
//         headers: {
//           "Content-Type": "application/json",
//         },
//         body: JSON.stringify({
//           status: status,
//         }),
//       }
//     );

//     const data = await response.json();

//     if (data.success) {
//       alert("Status successfully updated!");
//     } else {
//       alert(data.message);
//     }

//   } catch (error) {
//     console.error(error);
//     alert("Status update failed!");
//   }
// });

// //STATUS PENDING TO COMPLETE PROCESS

// async function updateStatus(id, status) {
//   try {
//     const response = await fetch(
//       `/api/applications/${id}/status`,
//       {
//         method: "PUT",

//         headers: {
//           "Content-Type": "application/json",
//         },

//         body: JSON.stringify({
//           status: status,
//         }),
//       }
//     );

//     const result = await response.json();

//     if (!response.ok) {
//       alert(result.error || "Status update failed");
//       return;
//     }

//     alert("Status successfully updated");

//   } catch (error) {
//     console.error("STATUS UPDATE ERROR:", error);

//     alert("Status update नहीं हो सका");
//   }
// }
