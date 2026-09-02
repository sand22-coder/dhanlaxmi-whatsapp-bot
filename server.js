require("dotenv").config();

const express = require("express");
const path = require("path");
const bcrypt = require("bcryptjs");
const ADMIN_TOKEN = "admin_logged_in";
const crypto = require("crypto");
const db = require("./db");

const app = express();
app.use(express.static("public"));



app.get("/login", (req, res) => {
  res.sendFile(
    path.join(
      __dirname,
      "public",
      "login_page",
      "login.html"
    )
  );
});


app.use(
  express.json({
    verify: (req, res, buffer) => {
      req.rawBody = buffer;
    },
  }),
);

// Request logger
app.use((req, res, next) => {
  console.log("REQUEST RECEIVED:", req.method, req.url);
  next();
});

function verifyMetaSignature(req, res, next) {
  const signature = req.get("x-hub-signature-256");

  if (!signature || !req.rawBody) {
    console.error("Meta signature or raw body missing");
    return res.sendStatus(401);
  }

  const expected =
    "sha256=" +
    crypto
      .createHmac("sha256", process.env.APP_SECRET)
      .update(req.rawBody)
      .digest("hex");

  const valid =
    signature.length === expected.length &&
    crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));

  if (!valid) {
    console.error("Invalid Meta webhook signature");
    return res.sendStatus(401);
  }

  next();
}

// Home route
app.get("/admin", (req, res) => {
  res.sendFile(
    path.join(
      __dirname,
      "public",
      "admin.html"
    )
  );
});



// ================================
// CHANGE ADMIN PASSWORD
// ================================

app.put("/api/admin/change-password", async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    // Check empty fields
    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: "Current और New Password required हैं",
      });
    }

    // Password थोड़ा सुरक्षित होना चाहिए
    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: "New Password कम से कम 6 characters का होना चाहिए",
      });
    }

    // Database से admin प्राप्त करें
    const selectSql = `
      SELECT *
      FROM admins
      LIMIT 1
    `;

    db.query(selectSql, async (error, results) => {
      if (error) {
        console.error(
          "CHANGE PASSWORD DATABASE ERROR:",
          error
        );

        return res.status(500).json({
          success: false,
          message: "Database error",
        });
      }

      // Admin नहीं मिला
      if (!results || results.length === 0) {
        return res.status(404).json({
          success: false,
          message: "Admin नहीं मिला",
        });
      }

      const admin = results[0];

      // Current password verify करें
      const passwordMatch = await bcrypt.compare(
        currentPassword,
        admin.password
      );

      if (!passwordMatch) {
        return res.status(401).json({
          success: false,
          message: "Current Password गलत है",
        });
      }

      // New password को hash करें
      const hashedPassword = await bcrypt.hash(
        newPassword,
        10
      );

      // Database में password update करें
      const updateSql = `
        UPDATE admins
        SET password = ?
        WHERE id = ?
      `;

      db.query(
        updateSql,
        [hashedPassword, admin.id],
        (updateError) => {
          if (updateError) {
            console.error(
              "PASSWORD UPDATE ERROR:",
              updateError
            );

            return res.status(500).json({
              success: false,
              message: "Password update नहीं हो सका",
            });
          }

          return res.json({
            success: true,
            message: "Password successfully changed",
          });
        }
      );
    });

  } catch (error) {
    console.error(
      "CHANGE PASSWORD ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
});




app.post("/api/admin/create", async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({
        success: false,
        message: "Username और Password required हैं",
      });
    }

    // Password को hash करना
    const hashedPassword = await bcrypt.hash(password, 10);

    const sql = `
      INSERT INTO admins (username, password)
      VALUES (?, ?)
    `;

    db.query(
      sql,
      [username, hashedPassword],
      (error, result) => {
        if (error) {
          console.error("ADMIN CREATE ERROR:", error);

          if (error.code === "ER_DUP_ENTRY") {
            return res.status(400).json({
              success: false,
              message: "यह username पहले से मौजूद है",
            });
          }

          return res.status(500).json({
            success: false,
            message: "Admin create नहीं हो सका",
          });
        }

        return res.json({
          success: true,
          message: "Admin successfully created",
          adminId: result.insertId,
        });
      }
    );

  } catch (error) {
    console.error("ADMIN CREATE ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
});

// ===============================
// WEBHOOK VERIFICATION
// ===============================

app.get("/webhook", (req, res) => {
  console.log("Webhook GET Request Received");
  console.log("Query:", req.query);

  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (mode === "subscribe" && token === VERIFY_TOKEN) {
    console.log("✅ Webhook verified successfully");
    return res.status(200).send(challenge);
  }

  console.error("❌ Webhook verification failed");
  return res.sendStatus(403);
});

// ===============================
// RECEIVE WHATSAPP MESSAGE
// ===============================

// Already processed WhatsApp message IDs
const processedMessages = new Set();

const userSessions = new Map();

app.post("/webhook", verifyMetaSignature, async (req, res) => {
  console.log("WhatsApp Webhook Data:");
  console.log(JSON.stringify(req.body, null, 2));

  // Meta ko turant response
  res.sendStatus(200);

  try {
    const entry = req.body.entry?.[0];
    const change = entry?.changes?.[0];
    const value = change?.value;

    if (change?.field !== "messages") {
      return;
    }

    const message = value?.messages?.[0];

    // Status events जैसे sent/delivered/read को ignore करें
    if (!message) {
      console.log("No user message found. Status/event ignored.");
      return;
    }

    // Message ID से duplicate रोकें
    const messageId = message.id;

    if (processedMessages.has(messageId)) {
      console.log("Duplicate message ignored:", messageId);
      return;
    }

    processedMessages.add(messageId);

    // Memory को बहुत बड़ा होने से रोकें
    if (processedMessages.size > 1000) {
      const firstId = processedMessages.values().next().value;
      processedMessages.delete(firstId);
    }

    const from = message.from;

    // ✅ Sahi tareeke se variables declare karo
    let userMessage = "";
    let rawUserMessage = "";

    if (message.type === "text") {
      rawUserMessage = message.text?.body?.trim() || "";
      userMessage = rawUserMessage.toLowerCase();
    } else if (message.type === "interactive") {
      if (message.interactive?.type === "list_reply") {
        userMessage = message.interactive.list_reply.id;
      } else if (message.interactive?.type === "button_reply") {
        userMessage = message.interactive.button_reply.id;
      } else {
        console.log("Unsupported interactive message");
        return;
      }
    } else {
      console.log("Message type:", message.type);
      return;
    }

    console.log("User Message:", userMessage);
    console.log("From:", from);

    // =========================
    // GLOBAL MAIN MENU
    // =========================

    if (
      userMessage === "main_menu" ||
      ["hi", "hello", "hii", "hey", "menu", "3"].includes(userMessage)
    ) {
      userSessions.delete(from);
      await sendMainMenu(from);
      return;
    }

    // =========================
    // SESSION FLOW - NAME
    // =========================

    const session = userSessions.get(from);

    // =========================
    // BACK SYSTEM
    // =========================

    if (userMessage === "back" || userMessage === "2") {
      const category = session?.category;

      // Purana name/address/confirmation wala session hata do
      userSessions.delete(from);

      // User ko wahi service-selection menu par wapas bhejo
      if (category === "computer_academy") {
        await sendComputerCoursesMenu(from);

      } else if (category === "mp_online") {
        await sendMPOnlineMenu(from);

      } else {
        // Agar category nahi mili to safe fallback
        await sendMainMenu(from);
      }

      return;
    }

  

    // =========================
    // SESSION FLOW - CUSTOM SERVICE
    // =========================

    if (session?.step === "waiting_for_custom_service") {
      const service = rawUserMessage.trim();

      if (service.length < 3) {
        await sendWhatsAppMessage(
          from,
          "❌ कृपया अपनी आवश्यक service का नाम सही तरीके से लिखें।",
        );
        return;
      }

      session.service = service;
      session.step = "waiting_for_name";
      userSessions.set(from, session);
      await sendWhatsAppMessage(from, "👤 कृपया अपना पूरा नाम लिखें।");
      return;
    }

    // =========================
    // SESSION FLOW - NAME
    // =========================

    if (session?.step === "waiting_for_name") {
      const name = rawUserMessage.trim();

      if (name.length < 2) {
        await sendWhatsAppMessage(
          from,
          "❌ कृपया कम से कम 2 अक्षरों का सही नाम लिखें।",
        );
        return;
      }

      session.name = name;
      session.step = "waiting_for_address";
      userSessions.set(from, session);
      await sendWhatsAppMessage(from, "📍 कृपया अपना पूरा Address लिखें।");
      return;
    }

    // =========================
    // SESSION FLOW - ADDRESS
    // =========================

    if (session?.step === "waiting_for_address") {
      const address = rawUserMessage.trim();

      if (address.length < 10) {
        await sendWhatsAppMessage(
          from,
          "❌ कृपया अपना पूरा और सही Address लिखें।",
        );
        return;
      }

      session.address = address;
      session.step = "waiting_for_confirmation";
      userSessions.set(from, session);
      await sendConfirmationButtons(from, session);
      return;
    }

    // =========================
    // SESSION FLOW - CONFIRM
    // =========================

    if (
      session?.step === "waiting_for_confirmation" &&
      ["confirm_application", "confirm", "1"].includes(userMessage)
    ) {
      try {
        await db.execute(
          `INSERT INTO applications
 (whatsapp_number, name, address, category, service, status)
 VALUES (?, ?, ?, ?, ?, ?)`,
          [
            from,
            session.name,
            session.address,
            session.category,
            session.service,
            "pending",
          ],
        );

        userSessions.delete(from);

        await sendResponseWithMainMenu(
          from,
          `✅ आपकी जानकारी सफलतापूर्वक submit हो गई।

          📚 Service: ${session.service}
          👤 Name: ${session.name}
          📍 Address: ${session.address}

          📌 Status: Pending

          📞 हमारी टीम जल्द ही आपसे संपर्क करेगी।

          🙏 हमारी सेवा का उपयोग करने के लिए धन्यवाद।`,
        );

        return;
      } catch (error) {
        console.error("❌ DATABASE INSERT ERROR FULL:");
        console.error("Message:", error.message);
        console.error("Code:", error.code);
        console.error("SQL State:", error.sqlState);
        console.error("SQL Message:", error.sqlMessage);
        console.error(error);

        await sendResponseWithMainMenu(
          from,
          "❌ आपकी जानकारी save नहीं हो सकी। कृपया बाद में दोबारा प्रयास करें, या फिर हमसे 7509795279 पर संपर्क करें। ",
        );

        return;
      }
    }

    // =========================
    // MAIN MENU HANDLING
    // =========================

    if (userMessage === "about_us") {
      await sendAboutUsMenu(from);
      return;
    } else if (userMessage === "computer_academy") {
      await sendComputerCoursesMenu(from);
      return;
    } else if (
      [
        "typing",
        "basic_computer",
        "advance_computer",
        "pgdca",
        "dca",
        "mp_online_work",
        "ms_office",
      ].includes(userMessage)
    ) {
      // पहले course की जानकारी
      await sendWhatsAppMessage(from, RESPONSES[userMessage]);

      userSessions.set(from, {
        category: "computer_academy",
        service: SERVICE_NAMES[userMessage],
        step: "waiting_for_name",
      });

      await sendWhatsAppMessage(from, "📝 *कृपया अपना पूरा नाम लिखें।*");
      return;
    } else if (userMessage === "computer_other") {
      userSessions.set(from, {
        category: "computer_academy",
        service: "",
        step: "waiting_for_custom_service",
      });

      await sendWhatsAppMessage(
        from,
        "✍️ कृपया नीचे लिखकर बताएं कौन-सा course करना चाहते है।",
      );
      return;
    } else if (userMessage === "mp_online") {
      await sendMPOnlineMenu(from);
      return;
    } else if (userMessage === "mp_other") {
      userSessions.set(from, {
        category: "mp_online",
        service: "",
        step: "waiting_for_custom_service",
      });

      await sendWhatsAppMessage(
        from,
        "✍️ कृपया नीचे लिखकर बताएं कि आपको कौन-सी MP Online service चाहिए।",
      );
      return;
    } else if (
      [
        "pan_card",
        "ayushman",
        "samagra",
        "income_certificate",
        "caste_certificate",
        "domicile",
        "scholarship",
        "online_forms",
        "bill_payment",
      ].includes(userMessage)
    ) {
      // पहले service की जानकारी भेजें
      await sendWhatsAppMessage(from, RESPONSES[userMessage]);

      // फिर session बनाएं
      userSessions.set(from, {
        category: "mp_online",
        service: SERVICE_NAMES[userMessage],
        step: "waiting_for_name",
      });

      // फिर नाम पूछें
      await sendWhatsAppMessage(from, "📝 *कृपया अपना पूरा नाम लिखें।*");

      return;
    }
  } catch (error) {
    console.error("Webhook Processing Error:");
    console.error(error);
  }
});



const requiredEnv = [
  "DB_HOST",
  "DB_USER",
  "DB_NAME",
  "DB_PASSWORD",
  "VERIFY_TOKEN",
  "WHATSAPP_ACCESS_TOKEN",
  "PHONE_NUMBER_ID",
  "APP_SECRET",
];

for (const key of requiredEnv) {
  if (!process.env[key]) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
}

const PORT = process.env.PORT || 5000;

// .env se values
const VERIFY_TOKEN = process.env.VERIFY_TOKEN;
const ACCESS_TOKEN = process.env.WHATSAPP_ACCESS_TOKEN;
const PHONE_NUMBER_ID = process.env.PHONE_NUMBER_ID;




//================================
// Call Whatsapp Api
// ===============================

async function callWhatsAppApi(body) {
  const url = `https://graph.facebook.com/v26.0/${PHONE_NUMBER_ID}/messages`;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${ACCESS_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      `WhatsApp API error ${response.status}: ${JSON.stringify(data)}`,
    );
  }

  return data;
}



// ===============================
// SEND WHATSAPP MESSAGE
// ===============================

async function sendWhatsAppMessage(to, message) {
  try {
    const data = await callWhatsAppApi({
      messaging_product: "whatsapp",
      to,
      type: "text",
      text: { body: message },
    });

    console.log("WhatsApp Send Response:", data);
    return data;
  } catch (error) {
    console.error("WhatsApp Send Error:", error.message);
    throw error;
  }
}





// ===============================
// SEND CONFIRMATION BUTTONS
// ===============================

async function sendConfirmationButtons(to, session) {
  const url = `https://graph.facebook.com/v26.0/${PHONE_NUMBER_ID}/messages`;

  const body = {
    messaging_product: "whatsapp",
    to: to,
    type: "interactive",

    interactive: {
      type: "button",

      body: {
        text: `📋 कृपया अपनी जानकारी check करें:

        📚 Service: ${session.service}
        👤 Name: ${session.name}
        📍 Address: ${session.address}

        क्या यह जानकारी सही है?`,
      },

      action: {
        buttons: [
          {
            type: "reply",
            reply: {
              id: "confirm_application",
              title: "✅ Confirm",
            },
          },
          {
            type: "reply",
            reply: {
              id: "back",
              title: "⬅️ Back",
            },
          },
          {
            type: "reply",
            reply: {
              id: "main_menu",
              title: "🏠 Main Menu",
            },
          },
        ],
      },
    },
  };

  try {
    const response = await fetch(url, {
      method: "POST",

      headers: {
        Authorization: `Bearer ${ACCESS_TOKEN}`,
        "Content-Type": "application/json",
      },

      body: JSON.stringify(body),
    });

    const data = await response.json();

    console.log("Confirmation Buttons Response:");
    console.log(JSON.stringify(data, null, 2));
  } catch (error) {
    console.error("Confirmation Buttons Error:");
    console.error(error.message);
  }
}




// ===============================
// MAIN MENU back button
// ===============================

async function sendResponseWithMainMenu(to, message) {
  const url = `https://graph.facebook.com/v26.0/${PHONE_NUMBER_ID}/messages`;

  const body = {
    messaging_product: "whatsapp",
    to,
    type: "interactive",
    interactive: {
      type: "button",
      body: { text: message },
      action: {
        buttons: [
          { type: "reply", reply: { id: "main_menu", title: "🏠 Main Menu" } },
        ],
      },
    },
  };

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${ACCESS_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    const data = await response.json();
    console.log("Reply Response:", JSON.stringify(data, null, 2));
  } catch (error) {
    console.error("Reply Error:", error.message);
  }
}




// ===============================
// MAIN MENU - CLICKABLE LIST
// ===============================

async function sendMainMenu(to) {
  const url = `https://graph.facebook.com/v26.0/${PHONE_NUMBER_ID}/messages`;

  const body = {
    messaging_product: "whatsapp",
    to: to,
    type: "interactive",

    interactive: {
      type: "list",

      header: {
        type: "text",
        text: "Dhanlaxmi Computer Academy",
      },

      body: {
        text: "कृपया नीचे से अपनी service चुनें:",
      },

      footer: {
        text: "Dhanlaxmi Computer Academy",
      },

      action: {
        button: "View Services",

        sections: [
          {
            title: "Our Services",

            rows: [
              {
                id: "about_us",
                title: "Direct Contact & join us",
                description: "हमसे सीधे संपर्क करें",
              },
              {
                id: "computer_academy",
                title: "Computer acadmy",
                description: "Computer courses",
              },
              {
                id: "mp_online",
                title: "MP Online Services",
                description: "MP Online की सभी सेवाएँ",
              },
            ],
          },
        ],
      },
    },
  };

  try {
    const response = await fetch(url, {
      method: "POST",

      headers: {
        Authorization: `Bearer ${ACCESS_TOKEN}`,
        "Content-Type": "application/json",
      },

      body: JSON.stringify(body),
    });

    const data = await response.json();

    console.log("Main Menu Response:");
    console.log(JSON.stringify(data, null, 2));
  } catch (error) {
    console.error("Main Menu Error:");
    console.error(error.message);
  }
}




// ===============================
// About Us
// ===============================

async function sendAboutUsMenu(to) {
  const url = `https://graph.facebook.com/v26.0/${PHONE_NUMBER_ID}/messages`;

  const body = {
    messaging_product: "whatsapp",
    to: to,
    type: "interactive",

    interactive: {
      type: "list",

      header: {
        type: "text",
        text: "About Us and Join with us on social media",
      },

      body: {
        text: "कृपया अपनी service चुनें: \n मेन्यू पर जाने के लिए 'menu' type करें।",
      },

      footer: {
        text: "Dhanlaxmi Computer Academy",
      },

      action: {
        button: "view Services",

        sections: [
          {
            title: "About Us & social media",

            rows: [
              {
                id: "whatsapp_group",
                title: "WhatsApp Group",
                description: "हमारे WhatsApp Group से जुड़ें",
              },
              {
                id: "website",
                title: "Our Website",
                description: "हमारी website देखें",
              },
              {
                id: "call",
                title: "Call Us",
                description: "हमसे सीधे संपर्क करें",
              },
              {
                id: "instagram",
                title: "Instagram",
                description: "follow on instagram",
              },
              {
                id: "email",
                title: "Email",
                description: "Contact us to email",
              },
            ],
          },
        ],
      },
    },
  };

  try {
    const response = await fetch(url, {
      method: "POST",

      headers: {
        Authorization: `Bearer ${ACCESS_TOKEN}`,
        "Content-Type": "application/json",
      },

      body: JSON.stringify(body),
    });

    const data = await response.json();

    console.log("Main Menu Response:");
    console.log(JSON.stringify(data, null, 2));
  } catch (error) {
    console.error("Main Menu Error:");
    console.error(error.message);
  }
}





// ===============================
// Computer course
// ===============================

async function sendComputerCoursesMenu(to) {
  const url = `https://graph.facebook.com/v26.0/${PHONE_NUMBER_ID}/messages`;

  const body = {
    messaging_product: "whatsapp",
    to: to,
    type: "interactive",

    interactive: {
      type: "list",

      header: {
        type: "text",
        text: "💻 Computer Courses",
      },

      body: {
        text: "कृपया अपना course चुनें: \n मेन्यू पर जाने के लिए 'menu' type करें।",
      },

      footer: {
        text: "Dhanlaxmi Computer Academy",
      },

      action: {
        button: "View Courses",

        sections: [
          {
            title: "Computer Courses",

            rows: [
              {
                id: "typing",
                title: "Typing",
                description: "Typing course services",
              },
              {
                id: "basic_computer",
                title: "Basic Computer",
                description: "Basic computer course services",
              },
              {
                id: "advance_computer",
                title: "Advance Computer",
                description: "Advance computer course services",
              },
              {
                id: "pgdca",
                title: "PGDCA",
                description:
                  "PGDCA (Post Graduate Diploma in Computer Applications) course services",
              },
              {
                id: "dca",
                title: "DCA",
                description:
                  "DCA (Diploma in Computer Applications) course services",
              },
              {
                id: "mp_online_work",
                title: "MP Online Work",
                description: "MP Online work services",
              },
              {
                id: "ms_office",
                title: "MS Office",
                description: "MS Office course services",
              },
              {
                id: "computer_other",
                title: "Other Service",
                description: "अपनी आवश्यक service लिखें",
              },
            ],
          },
        ],
      },
    },
  };

  try {
    const response = await fetch(url, {
      method: "POST",

      headers: {
        Authorization: `Bearer ${ACCESS_TOKEN}`,
        "Content-Type": "application/json",
      },

      body: JSON.stringify(body),
    });

    const data = await response.json();

    console.log("Computer Courses Menu Response:");
    console.log(JSON.stringify(data, null, 2));
  } catch (error) {
    console.error("Computer Courses Menu Error:");
    console.error(error.message);
  }
}




// ===============================
// MP ONLINE Services
// ===============================

async function sendMPOnlineMenu(to) {
  const url = `https://graph.facebook.com/v26.0/${PHONE_NUMBER_ID}/messages`;

  const body = {
    messaging_product: "whatsapp",
    to: to,
    type: "interactive",

    interactive: {
      type: "list",

      header: {
        type: "text",
        text: "💻 MP Online Services",
      },

      body: {
        text: "कृपया अपनी service चुनें:",
      },

      footer: {
        text: "Dhanlaxmi Computer Academy",
      },

      action: {
        button: "View Services",

        sections: [
          {
            title: "MP Online Services",

            rows: [
              {
                id: "pan_card",
                title: "PAN Card",
                description: "PAN Card बनवाना / सुधार",
              },
              {
                id: "ayushman",
                title: "Ayushman Card",
                description: "Ayushman Card service",
              },
              {
                id: "samagra",
                title: "Samagra ID",
                description: "Samagra ID service",
              },
              {
                id: "income_certificate",
                title: "Income Certificate",
                description: "Income Certificate",
              },
              {
                id: "caste_certificate",
                title: "Caste Certificate",
                description: "Caste Certificate",
              },
              {
                id: "domicile",
                title: "Domicile Certificate",
                description: "Domicile Certificate",
              },
              {
                id: "scholarship",
                title: "Scholarship",
                description: "Scholarship services",
              },
              {
                id: "online_forms",
                title: "Online Forms",
                description: "Online form services",
              },
              {
                id: "bill_payment",
                title: "Bill Payment",
                description: "Bill payment service",
              },
              {
                id: "mp_other",
                title: "Other Service",
                description: "अपनी आवश्यक service लिखें",
              },
            ],
          },
        ],
      },
    },
  };

  try {
    const response = await fetch(url, {
      method: "POST",

      headers: {
        Authorization: `Bearer ${ACCESS_TOKEN}`,
        "Content-Type": "application/json",
      },

      body: JSON.stringify(body),
    });

    const data = await response.json();

    console.log("MP Online Menu Response:");
    console.log(JSON.stringify(data, null, 2));
  } catch (error) {
    console.error("MP Online Menu Error:");
    console.error(error.message);
  }
}



const RESPONSES = {
  // About Us
  whatsapp_group: `👥 *WhatsApp Group*\n\n
    हमारे WhatsApp Group से जुड़ें:\n
    https://chat.whatsapp.com/GLdxiHXE4TcDVDpCFICm38`,

  website: `🌐 *Website*\n\nSorry, website coming soon.`,

  call: `📞 *Contact Us*\n\n+91 7509795279 & 8305137492`,

  instagram: `📸 *Instagram*\n\n
    https://www.instagram.com/dhanlaxmi_computer_007k?igsi=MW83cXNjZzA2NHB1cg==`,

  email: `📧 *Email*\n\ndhanlaxmimponline@gmail.com`,

  other_service: `📝 कृपया बताएं आपको कौन-सी service चाहिए। \n\n
    अपनी आवश्यक service का नाम लिखें।`,

  // Computer Courses

  typing: `⌨️ *Typing Course*\n\n  
    हिंदी और English में तेज़ और सही टाइपिंग करना सीखें।
    अभी शुरू करें और अपनी टाइपिंग की स्पीड बढ़ाएँ! \n\n आज ही धनलक्ष्मी कंप्यूटर अकादमी से जुड़ें और अपने कंप्यूटर कौशल को बेहतर बनाएं! \n *7509795279*`,

  basic_computer: `💻 *Basic Computer Course*\n\n
        कंप्यूटर की Basic Knowledge सीखें और कंप्यूटर का सही तरीके से उपयोग करना जानें।
        Typing, MS Word, MS Excel, Internet और अन्य जरूरी Computer Skills सीखें।.\n\n आज ही धनलक्ष्मी कंप्यूटर अकादमी से जुड़ें और अपने कंप्यूटर कौशल को बेहतर बनाएं! \n *7509795279*`,

  advance_computer: `💻 *Advance Computer Course*\n\n
    कंप्यूटर की Advanced Knowledge सीखें और अपने Computer Skills को बेहतर बनाएं।
    Advanced Excel, PowerPoint, Internet, Data Management और अन्य जरूरी Advanced Skills सीखें।
    \n\n आज ही धनलक्ष्मी कंप्यूटर अकादमी से जुड़ें और अपने कंप्यूटर कौशल को बेहतर बनाएं!.`,

  pgdca: `📜 *PGDCA*\n\n
    PGDCA (Post Graduate Diploma in Computer Applications) का Complete Course सीखें और अपने Computer Skills को Professional Level तक बढ़ाएं।
    Programming, Database, MS Office, Internet और अन्य जरूरी Computer Applications का ज्ञान प्राप्त करें। \n\n आज ही धनलक्ष्मी कंप्यूटर अकादमी से जुड़ें और अपने कंप्यूटर कौशल को बेहतर बनाएं! \n *7509795279*.`,

  dca: `📜 *DCA*\n\n
     DCA (Diploma in Computer Applications) का Complete Course सीखें और अपने Computer Skills को मजबूत बनाएं।
    MS Word, MS Excel, PowerPoint, Internet, Typing और अन्य जरूरी Computer Applications का ज्ञान प्राप्त करें। 
    \n\n आज ही धनलक्ष्मी कंप्यूटर अकादमी से जुड़ें और अपने कंप्यूटर कौशल को बेहतर बनाएं! \n *7509795279*.`,

  mp_online_work: `🖥️ *MP Online Work Course*\n\n
     MP Online की विभिन्न Online Services और Digital Services का उपयोग करना सीखें।
    Online Form, Certificate, Application, Payment और अन्य जरूरी Online Services की जानकारी प्राप्त करें।
    \n\n आज ही धनलक्ष्मी कंप्यूटर अकादमी से जुड़ें और अपने कंप्यूटर कौशल को बेहतर बनाएं! \n *7509795279*.`,

  ms_office: `📑 *MS Office Course*\n\n
    MS Office के जरूरी Applications को आसान तरीके से सीखें और अपने Computer Skills को बेहतर बनाएं।
    MS Word, MS Excel, MS PowerPoint, MS Access और अन्य Office Tools का Practical ज्ञान
    \n\n आज ही धनलक्ष्मी कंप्यूटर अकादमी से जुड़ें और अपने कंप्यूटर कौशल को बेहतर बनाएं! \n *7509795279*.`,

  // MP Online Services

  pan_card: `🪪 *PAN Card*\n\n
    1. New pan \n
    2. correction pan card\n
    pan card se jo bhi related problem ho to contact kre \n *7509795279* `,

  ayushman: `🏥 *Ayushman Card*\n\n
    New apply, update or adhik info ya issue ke liye contact kre. \n *7509795279*`,

  samagra: `🆔 *Samagra ID*\n\n
    Samagra se related koi bhi issue Contact us \n *7509795279*.`,

  income_certificate: `📄 *Income Certificate*\n\n
    immediately apply krway only 200 rupees me more info follow & contact us \n *7509795279*.`,

  caste_certificate: `📄 *Caste Certificate*\n\n
    only 750 rupey/- me more info follow & contact us \n *7509795279*`,

  domicile: `📄 *Domicile Certificate*\n\n
    immediately apply krway only 200 rupees me more info follow & contact us \n *7509795279*`,

  scholarship: `🎓 *Scholarship*\n\n
    scholar form fill krway \n *7509795279*.`,

  online_forms: `📝 *Online Forms*\n\n
    Any Government form fill krway \n *7509795279*.`,

  bill_payment: `💳 *Bill Payment*\n\n
    https://billing.mpez.co.in/ Check kre \n *7509795279*.`,
};

const SERVICE_NAMES = {
  typing: "Typing",
  basic_computer: "Basic Computer",
  advance_computer: "Advance Computer",
  pgdca: "PGDCA",
  dca: "DCA",
  mp_online_work: "MP Online Work",
  ms_office: "MS Office",

  pan_card: "PAN Card",
  ayushman: "Ayushman",
  samagra: "Samagra",
  income_certificate: "Income Certificate",
  caste_certificate: "Caste Certificate",
  domicile: "Domicile Certificate",
  scholarship: "Scholarship",
  online_forms: "Online forms",
  bill_payment: "Bill payment",
  mp_other: "Other",
};





// ===============================
// DATABASE CONNECTION TEST
// ===============================

async function testDatabaseConnection() {
  try {
    const connection = await db.getConnection();

    console.log("MySQL Database Connected Successfully!");

    connection.release();
  } catch (error) {
    console.error("MySQL Database Connection Failed:");
    console.error(error.message);
  }
}

testDatabaseConnection();



// ===============================
// START SERVER
// ===============================

console.log("ABOUT TO START SERVER");


// Add applications API

app.get("/api/applications", async (req, res) => {
  try {
    const [rows] = await db.query(
      "SELECT * FROM applications ORDER BY created_at DESC"
    );

    res.json(rows);
  } catch (error) {
    console.error("APPLICATION FETCH ERROR:", error);

    res.status(500).json({
      error: "Database se applications load nahi ho saki",
    });
  }
});




// UPDATE APPLICATIONS SET

app.put("/api/applications/:id/status", async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const allowedStatuses = [
      "pending",
      "approved",
      "completed",
      "rejected",
    ];

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid status",
      });
    }

    // पहले database से application निकालें
    const [applications] = await db.execute(
      "SELECT * FROM applications WHERE id = ?",
      [id]
    );

    if (applications.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Application not found",
      });
    }

    const application = applications[0];

    // Database में status update करें
    await db.execute(
      "UPDATE applications SET status = ? WHERE id = ?",
      [status, id]
    );

    // अगर status Completed है तो WhatsApp message भेजें
    if (status === "completed") {
      await sendWhatsAppMessage(
        application.whatsapp_number,
        `🎉 खुशखबरी!

        आपका ${application.service} का काम सफलतापूर्वक पूरा हो गया है। ✅

        📞 किसी भी जानकारी के लिए आप हमसे संपर्क कर सकते हैं।

        🙏 हमारी सेवा का उपयोग करने के लिए आपका हार्दिक धन्यवाद।`
      );
    }

    res.json({
      success: true,
      message: "Status updated successfully",
    });

  } catch (error) {
    console.error("STATUS UPDATE ERROR:", error);

    res.status(500).json({
      success: false,
      message: "Failed to update status",
    });
  }
});



//login API add

  app.post("/api/admin/login", async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({
        success: false,
        message: "Username और Password required हैं",
      });
    }

    const sql = `
      SELECT *
      FROM admins
      WHERE username = ?
      LIMIT 1
    `;

    db.query(sql, [username], async (error, results) => {
      if (error) {
        console.error("ADMIN LOGIN DATABASE ERROR:", error);

        return res.status(500).json({
          success: false,
          message: "Database error",
        });
      }

      if (!results || results.length === 0) {
        return res.status(401).json({
          success: false,
          message: "गलत Username या Password",
        });
      }

      const admin = results[0];

      const passwordMatch = await bcrypt.compare(
        password,
        admin.password
      );

      if (!passwordMatch) {
        return res.status(401).json({
          success: false,
          message: "गलत Username या Password",
        });
      }

      return res.json({
        success: true,
        token: "admin_logged_in",
        message: "Login successful",
      });

    });

  } catch (error) {
    console.error("ADMIN LOGIN ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
});







//Days ike base par DELETE API
app.delete("/api/applications/delete-old/:days", async (req, res) => {
  try {
    const days = Number(req.params.days);

    const allowedDays = [7, 14, 30];

    if (!allowedDays.includes(days)) {
      return res.status(400).json({
        success: false,
        message: "Invalid number of days",
      });
    }

    const [result] = await db.execute(
      `
      DELETE FROM applications
      WHERE created_at < DATE_SUB(NOW(), INTERVAL ${days} DAY)
      `
    );

    res.json({
      success: true,
      message: `${result.affectedRows} old applications deleted successfully`,
    });

  } catch (error) {
    console.error("OLD APPLICATIONS DELETE ERROR:", error);

    res.status(500).json({
      success: false,
      message: "Old applications delete failed",
    });
  }
});


//MULTIPLE DELETE API

app.delete("/api/applications/delete-selected", async (req, res) => {
  try {
    const { ids } = req.body;

    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No applications selected",
      });
    }

    const placeholders = ids.map(() => "?").join(",");

    const [result] = await db.execute(
      `DELETE FROM applications WHERE id IN (${placeholders})`,
      ids
    );

    res.json({
      success: true,
      message: `${result.affectedRows} applications deleted successfully`,
    });

  } catch (error) {
    console.error("MULTIPLE DELETE ERROR:", error);

    res.status(500).json({
      success: false,
      message: "Applications delete failed",
    });
  }
});


//DELETE API


app.delete("/api/applications/:id", async (req, res) => {
  try {
    const { id } = req.params;

    const [result] = await db.execute(
      "DELETE FROM applications WHERE id = ?",
      [id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: "Application not found",
      });
    }

    res.json({
      success: true,
      message: "Application deleted successfully",
    });

  } catch (error) {
    console.error("APPLICATION DELETE ERROR:", error);

    res.status(500).json({
      success: false,
      message: "Application delete failed",
    });
  }
});


// LISTEN SERVER

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on port ${PORT}`);
});
