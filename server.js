require("dotenv").config();

const express = require("express");
const crypto = require("crypto");
const mysql = require("mysql2/promise");

const app = express();

const PORT = process.env.PORT || 10000;

const VERIFY_TOKEN = process.env.VERIFY_TOKEN;
const ACCESS_TOKEN = process.env.WHATSAPP_ACCESS_TOKEN;
const PHONE_NUMBER_ID = process.env.PHONE_NUMBER_ID;
const APP_SECRET = process.env.APP_SECRET;

if (!APP_SECRET) {
  throw new Error("APP_SECRET environment variable is missing");
}

if (!process.env.APP_SECRET) {
 console.error("APP_SECRET missing");
 process.exit(1);
}


const GRAPH_API_VERSION = "v26.0";
const SESSION_EXPIRY_MS = 30 * 60 * 1000;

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

const missingEnv = requiredEnv.filter((key) => !process.env[key]);

if (missingEnv.length > 0) {
  console.error(
    "Missing required environment variables:",
    missingEnv.join(", "),
  );
  process.exit(1);
}

/*
 IMPORTANT:
 express.json() sirf EK baar hona chahiye.
 buf ko Buffer format mein hi rakha gaya hai, jisse HMAC validation sahi hoti hai.
*/
app.use(
  express.json({
    verify: (req, res, buf) => {
      req.rawBody = buf;
    },
  }),
);

/* =========================
 DATABASE CONNECTION
========================= */

const dbPool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 5,
  queueLimit: 0,
});

async function testDatabaseConnection() {
  try {
    const connection = await dbPool.getConnection();
    console.log("MySQL Database Connected Successfully");
    connection.release();
  } catch (error) {
    console.error("MySQL Database Connection Failed:", error.message);
  }
}

/* =========================
 SESSION / SERVICE DATA
========================= */

const userSessions = new Map();

const SERVICE_NAMES = {
  typing: "Typing",
  basic_computer: "Basic Computer",
  advance_computer: "Advance Computer",
  pgdca: "PGDCA",
  dca: "DCA",
  mp_online_work: "MP Online Work",
  ms_office: "MS Office",

  pan_card: "PAN Card",
  ayushman: "Ayushman Card",
  samagra: "Samagra ID",
  income_certificate: "Income Certificate",
  caste_certificate: "Caste Certificate",
  domicile: "Domicile Certificate",
  scholarship: "Scholarship",
  online_forms: "Online Forms",
  bill_payment: "Bill Payment",
};

const COMPUTER_SERVICE_IDS = [
  "typing",
  "basic_computer",
  "advance_computer",
  "pgdca",
  "dca",
  "mp_online_work",
  "ms_office",
];

const MP_ONLINE_SERVICE_IDS = [
  "pan_card",
  "ayushman",
  "samagra",
  "income_certificate",
  "caste_certificate",
  "domicile",
  "scholarship",
  "online_forms",
  "bill_payment",
];

/* =========================
 META SIGNATURE SECURITY
========================= */

function verifyMetaSignature(req, res, next) {

  if (!APP_SECRET) {
    console.error("APP_SECRET is missing");
    return res.sendStatus(500);
  }
  
  const signature = req.get("x-hub-signature-256");

  if (!signature || !req.rawBody) {
    console.error("Webhook rejected: signature or raw body missing");
    return res.sendStatus(401);
  }

  const expectedSignature =
    "sha256=" +
    crypto.createHmac("sha256", APP_SECRET).update(req.rawBody).digest("hex");

  const receivedBuffer = Buffer.from(signature, "utf8");
  const expectedBuffer = Buffer.from(expectedSignature, "utf8");

  if (
    receivedBuffer.length !== expectedBuffer.length ||
    !crypto.timingSafeEqual(receivedBuffer, expectedBuffer)
  ) {
    console.error("Webhook rejected: invalid Meta signature");
    return res.sendStatus(401);
  }

  next();
}

/* =========================
 WHATSAPP API HELPER
========================= */

async function callWhatsAppApi(body) {
  const url = `https://graph.facebook.com/${GRAPH_API_VERSION}/${PHONE_NUMBER_ID}/messages`;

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
    console.error("WhatsApp API Error:", response.status, data);

    const message =
      data?.error?.message ||
      `WhatsApp API request failed with status ${response.status}`;

    throw new Error(message);
  }

  return data;
}

async function sendWhatsAppMessage(to, text) {
  const body = {
    messaging_product: "whatsapp",
    to,
    type: "text",
    text: {
      preview_url: false,
      body: text,
    },
  };

  const data = await callWhatsAppApi(body);
  console.log("Text message sent:", data);
  return data;
}

/* =========================
 WHATSAPP MENUS
========================= */

async function sendMainMenu(to) {
  const body = {
    messaging_product: "whatsapp",
    to,
    type: "interactive",
    interactive: {
      type: "list",
      header: {
        type: "text",
        text: "Dhanlaxmi Services",
      },
      body: {
        text: "कृपया अपनी आवश्यक service चुनें:",
      },
      footer: {
        text: "Dhanlaxmi Computer Academy",
      },
      action: {
        button: "View Services",
        sections: [
          {
            title: "Services",
            rows: [
              {
                id: "computer_courses_menu",
                title: "Computer Courses",
                description: "Computer courses और training",
              },
              {
                id: "mp_online_menu",
                title: "MP Online Services",
                description: "Documents, certificates और online work",
              },
            ],
          },
        ],
      },
    },
  };

  const data = await callWhatsAppApi(body);
  console.log("Main Menu Response:", data);
  return data;
}

async function sendComputerCoursesMenu(to) {
  const body = {
    messaging_product: "whatsapp",
    to,
    type: "interactive",
    interactive: {
      type: "list",
      header: {
        type: "text",
        text: "Computer Courses",
      },
      body: {
        text: "कृपया अपना course चुनें। Main menu के लिए menu लिखें।",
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
                description: "Typing course",
              },
              {
                id: "basic_computer",
                title: "Basic Computer",
                description: "Basic computer course",
              },
              {
                id: "advance_computer",
                title: "Advance Computer",
                description: "Advance computer course",
              },
              {
                id: "pgdca",
                title: "PGDCA",
                description: "Post Graduate Diploma course",
              },
              {
                id: "dca",
                title: "DCA",
                description: "Diploma in Computer Applications",
              },
              {
                id: "mp_online_work",
                title: "MP Online Work",
                description: "MP Online related work",
              },
              {
                id: "ms_office",
                title: "MS Office",
                description: "MS Office training",
              },
              {
                id: "computer_other",
                title: "Other Service",
                description: "अपनी जरूरत लिखें",
              },
            ],
          },
        ],
      },
    },
  };

  const data = await callWhatsAppApi(body);
  console.log("Computer Courses Menu Response:", data);
  return data;
}

async function sendMpOnlineMenu(to) {
  const body = {
    messaging_product: "whatsapp",
    to,
    type: "interactive",
    interactive: {
      type: "list",
      header: {
        type: "text",
        text: "MP Online Services",
      },
      body: {
        text: "कृपया अपनी service चुनें। Main menu के लिए menu लिखें।",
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
                description: "PAN Card service",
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
                description: "Income certificate service",
              },
              {
                id: "caste_certificate",
                title: "Caste Certificate",
                description: "Caste certificate service",
              },
              {
                id: "domicile",
                title: "Domicile",
                description: "Domicile certificate service",
              },
              {
                id: "scholarship",
                title: "Scholarship",
                description: "Scholarship related work",
              },
              {
                id: "online_forms",
                title: "Online Forms",
                description: "Online form filling",
              },
              {
                id: "bill_payment",
                title: "Bill Payment",
                description: "Electricity and other bill payment",
              },
              {
                id: "mp_other",
                title: "Other Service",
                description: "अपनी जरूरत लिखें",
              },
            ],
          },
        ],
      },
    },
  };

  const data = await callWhatsAppApi(body);
  console.log("MP Online Menu Response:", data);
  return data;
}

async function sendConfirmationButtons(to, session) {
  const body = {
    messaging_product: "whatsapp",
    to,
    type: "interactive",
    interactive: {
      type: "button",
      body: {
        text: `कृपया अपनी जानकारी जांचें:

Service: ${session.service}
Name: ${session.name}
Address: ${session.address}

क्या यह जानकारी सही है?`,
      },
      action: {
        buttons: [
          {
            type: "reply",
            reply: {
              id: "confirm_application",
              title: "Confirm",
            },
          },
          {
            type: "reply",
            reply: {
              id: "back",
              title: "Back",
            },
          },
          {
            type: "reply",
            reply: {
              id: "main_menu",
              title: "Main Menu",
            },
          },
        ],
      },
    },
  };

  const data = await callWhatsAppApi(body);
  console.log("Confirmation Buttons Response:", data);
  return data;
}

/* =========================
 DATABASE FUNCTIONS
========================= */

async function saveApplication(from, session) {
  const sql = `
 INSERT INTO applications
 (whatsapp_number, category, service, customer_name, customer_address, status)
 VALUES (?, ?, ?, ?, ?, ?)
 `;

  const values = [
    from,
    session.category,
    session.service,
    session.name,
    session.address,
    "pending",
  ];

  const [result] = await dbPool.execute(sql, values);
  return result;
}

/* =========================
 SESSION FUNCTIONS
========================= */

function createSession(category, service) {
  return {
    category,
    service,
    name: "",
    address: "",
    step: "waiting_for_name",
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

function isSessionExpired(session) {
  return Date.now() - session.updatedAt > SESSION_EXPIRY_MS;
}

/* =========================
 BASIC ROUTES
========================= */

app.get("/", (req, res) => {
  res.status(200).send("Dhanlaxmi WhatsApp Bot is running.");
});

/*
 Meta Dashboard webhook verification.
 Is route par verifyMetaSignature nahi lagana hai.
*/
app.get("/webhook", (req, res) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (mode === "subscribe" && token === VERIFY_TOKEN) {
    console.log("Webhook verified successfully");
    return res.status(200).send(challenge);
  }

  console.warn("Webhook verification failed");
  return res.sendStatus(403);
});

/* =========================
 WEBHOOK POST HANDLER
========================= */

app.post("/webhook", verifyMetaSignature, async (req, res) => {

  //==================================================================
  //Meta ko immediately 200 bhejna zaroori hai.
  //Isse retry issue kam hota hai.
  //=====================================================================

  res.sendStatus(200);

  try {
    const body = req.body;

    if (body.object !== "whatsapp_business_account") {
      return;
    }

    for (const entry of body.entry || []) {
      for (const change of entry.changes || []) {
        const value = change.value;

        if (!value) {
          continue;
        }

        //=================================================
        //Status events: delivered, read, failed, etc.
        //=================================================

        if (value.statuses) {
          for (const status of value.statuses) {
            console.log(
              "Message Status:",
              status.id,
              status.status,
              status.timestamp,
            );
          }
        }

        //===================================================================
        //User messages absent ho sakte hain, jaise status-only webhook.
        //===================================================================

        if (!value.messages || value.messages.length === 0) {
          continue;
        }

        for (const message of value.messages) {
          const from = message.from;

          if (!from) {
            continue;
          }

          let rawUserMessage = "";
          let userMessage = "";

          if (message.type === "text") {
            rawUserMessage = message.text?.body?.trim() || "";
            userMessage = rawUserMessage.toLowerCase();
          } else if (message.type === "interactive") {
            if (message.interactive?.type === "list_reply") {
              userMessage = message.interactive.list_reply.id || "";
              rawUserMessage =
                message.interactive.list_reply.title?.trim() || "";
            } else if (message.interactive?.type === "button_reply") {
              userMessage = message.interactive.button_reply.id || "";
              rawUserMessage =
                message.interactive.button_reply.title?.trim() || "";
            } else {
              console.log(
                "Unsupported interactive type:",
                message.interactive?.type,
              );
              continue;
            }
          } else {
            console.log("Unsupported message type:", message.type);
            await sendWhatsAppMessage(
              from,
              "कृपया text message या menu option का उपयोग करें।",
            );
            continue;
          }

          console.log("User:", from);
          console.log("User message:", userMessage);

          //========================================================================
          //menu / main_menu kisi bhi step par session hata kar main menu dikhaega.
          //=========================================================================

          if (
            userMessage === "menu" ||
            userMessage === "main menu" ||
            userMessage === "main_menu"
          ) {
            userSessions.delete(from);
            await sendMainMenu(from);
            continue;
          }

          //==========================
          // Session expiry check.
          //==========================

          const existingSession = userSessions.get(from);

          if (existingSession && isSessionExpired(existingSession)) {
            userSessions.delete(from);

            await sendWhatsAppMessage(
              from,
              "आपका पुराना session expire हो गया है। कृपया फिर से service चुनें।",
            );

            await sendMainMenu(from);
            continue;
          }

          //==========================
          // Main menu routing.
          //==========================

          if (userMessage === "computer_courses_menu") {
            userSessions.delete(from);
            await sendComputerCoursesMenu(from);
            continue;
          }

          if (userMessage === "mp_online_menu") {
            userSessions.delete(from);
            await sendMpOnlineMenu(from);
            continue;
          }

          //========================
          // Custom Computer service.
          //===========================

          if (userMessage === "computer_other") {
            userSessions.set(from, {
              category: "computer_academy",
              service: "",
              name: "",
              address: "",
              step: "waiting_for_custom_service",
              createdAt: Date.now(),
              updatedAt: Date.now(),
            });

            await sendWhatsAppMessage(
              from,
              "कृपया लिखकर बताएं कि आपको कौन-सी Computer Academy service चाहिए।",
            );
            continue;
          }

          //============================
          //Custom MP Online service.
          //============================

          if (userMessage === "mp_other") {
            userSessions.set(from, {
              category: "mp_online",
              service: "",
              name: "",
              address: "",
              step: "waiting_for_custom_service",
              createdAt: Date.now(),
              updatedAt: Date.now(),
            });

            await sendWhatsAppMessage(
              from,
              "कृपया लिखकर बताएं कि आपको कौन-सी MP Online service चाहिए।",
            );
            continue;
          }

          //==================================
          //Normal Computer course selection.
          //==================================

          if (COMPUTER_SERVICE_IDS.includes(userMessage)) {
            userSessions.set(
              from,
              createSession("computer_academy", SERVICE_NAMES[userMessage]),
            );

            await sendWhatsAppMessage(
              from,
              `आपने ${SERVICE_NAMES[userMessage]} चुना है।

              कृपया अपना पूरा नाम लिखें।`,
            );
            continue;
          }

          //=====================================
          // Normal MP Online service selection.
          //=====================================

          if (MP_ONLINE_SERVICE_IDS.includes(userMessage)) {
            userSessions.set(
              from,
              createSession("mp_online", SERVICE_NAMES[userMessage]),
            );

            await sendWhatsAppMessage(
              from,
              `आपने ${SERVICE_NAMES[userMessage]} चुना है।

              कृपया अपना पूरा नाम लिखें।`,
            );
            continue;
          }

          //==========================
          //Confirmation buttons.
          //==========================

          if (userMessage === "main_menu") {
            userSessions.delete(from);
            await sendMainMenu(from);
            continue;
          }

          if (userMessage === "back") {
            const session = userSessions.get(from);

            if (!session) {
              await sendMainMenu(from);
              continue;
            }

            session.step = "waiting_for_address";
            session.updatedAt = Date.now();

            await sendWhatsAppMessage(from, "कृपया अपना पता फिर से लिखें।");
            continue;
          }

          if (userMessage === "confirm_application") {
            const session = userSessions.get(from);

            if (
              !session ||
              session.step !== "waiting_for_confirmation" ||
              !session.service ||
              !session.name ||
              !session.address
            ) {
              userSessions.delete(from);

              await sendWhatsAppMessage(
                from,
                "आपका session उपलब्ध नहीं है। कृपया फिर से service चुनें।",
              );

              await sendMainMenu(from);
              continue;
            }

            try {
              await saveApplication(from, session);

              await sendWhatsAppMessage(
                from,
                `धन्यवाद ${session.name}!

                आपकी request सफलतापूर्वक दर्ज हो गई है।

                Service: ${session.service}
                Address: ${session.address}

                हम जल्द ही आपसे संपर्क करेंगे।`,
              );

              userSessions.delete(from);
            } catch (error) {
              console.error("Database insert error:", error.message);

              await sendWhatsAppMessage(
                from,
                "आपकी जानकारी save नहीं हो सकी। कृपया थोड़ी देर बाद फिर से कोशिश करें।",
              );
            }

            continue;
          }

          /*
 User ke active session ka next step handle karein.
 */
          const session = userSessions.get(from);

          if (!session) {
            await sendMainMenu(from);
            continue;
          }

          if (session.step === "waiting_for_custom_service") {
            const service = rawUserMessage.trim();

            if (service.length < 2) {
              await sendWhatsAppMessage(
                from,
                "कृपया कम से कम 2 अक्षरों में अपनी service लिखें।",
              );
              continue;
            }

            session.service = service;
            session.step = "waiting_for_name";
            session.updatedAt = Date.now();

            await sendWhatsAppMessage(
              from,
              "धन्यवाद। अब कृपया अपना पूरा नाम लिखें।",
            );
            continue;
          }

          if (session.step === "waiting_for_name") {
            const name = rawUserMessage.trim();

            if (name.length < 2) {
              await sendWhatsAppMessage(from, "कृपया अपना सही पूरा नाम लिखें।");
              continue;
            }

            session.name = name;
            session.step = "waiting_for_address";
            session.updatedAt = Date.now();

            await sendWhatsAppMessage(
              from,
              "धन्यवाद। अब कृपया अपना पूरा पता लिखें।",
            );
            continue;
          }

          if (session.step === "waiting_for_address") {
            const address = rawUserMessage.trim();

            if (address.length < 5) {
              await sendWhatsAppMessage(from, "कृपया अपना पूरा पता लिखें।");
              continue;
            }

            session.address = address;
            session.step = "waiting_for_confirmation";
            session.updatedAt = Date.now();

            await sendConfirmationButtons(from, session);
            continue;
          }

          if (session.step === "waiting_for_confirmation") {
            await sendConfirmationButtons(from, session);
            continue;
          }

          userSessions.delete(from);
          await sendMainMenu(from);
        }
      }
    }
  } catch (error) {
    console.error("Webhook processing error:", error.message);
  }
});

/* =========================
 START SERVER
========================= */

testDatabaseConnection();

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

// require("dotenv").config();

// const requiredEnv = [
//   "DB_HOST",
//   "DB_USER",
//   "DB_NAME",
//   "DB_PASSWORD",
//   "VERIFY_TOKEN",
//   "WHATSAPP_ACCESS_TOKEN",
//   "PHONE_NUMBER_ID",
// ];

// for (const key of requiredEnv) {
//   if (!process.env[key]) {
//     throw new Error(`Missing required environment variable: ${key}`);
//   }
// }

// const express = require("express");

// // DATABASE CONNECT
// const db = require("./db");

// const PORT = process.env.PORT || 5000;

// // .env se values
// const VERIFY_TOKEN = process.env.VERIFY_TOKEN;
// const ACCESS_TOKEN = process.env.WHATSAPP_ACCESS_TOKEN;
// const PHONE_NUMBER_ID = process.env.PHONE_NUMBER_ID;

// // ===============================
// // RAW BODY CAPTURE FOR SIGNATURE
// // ===============================
// const app = express();

// // Request logger
// app.use((req, res, next) => {
//   console.log("REQUEST RECEIVED:", req.method, req.url);
//   next();
// });

// // ===============================
// // WEBHOOK SIGNATURE VERIFICATION
// // ===============================

// const crypto = require("crypto");

// app.use(
//  express.json({
//  verify: (req, res, buf) => {
//  req.rawBody = buf;
//  },
//  }),
// );

// function verifyMetaSignature(req, res, next) {
//  const signature = req.get("x-hub-signature-256");

//  if (!signature || !req.rawBody) {
//  return res.sendStatus(401);
//  }

//  const expected =
//  "sha256=" +
//  crypto
// .createHmac("sha256", process.env.APP_SECRET)
// .update(req.rawBody)
// .digest("hex");

//  const actualBuffer = Buffer.from(signature);
//  const expectedBuffer = Buffer.from(expected);

//  if (
//  actualBuffer.length !== expectedBuffer.length ||
//  !crypto.timingSafeEqual(actualBuffer, expectedBuffer)
//  ) {
//  return res.sendStatus(401);
//  }

//  next();
// }

// app.get("/webhook", (req, res) => {
//  const mode = req.query["hub.mode"];
//  const token = req.query["hub.verify_token"];
//  const challenge = req.query["hub.challenge"];

//  if (mode === "subscribe" && token === VERIFY_TOKEN) {
//  return res.status(200).send(challenge);
//  }

//  return res.sendStatus(403);
// });

// // app.post("/webhook", verifyMetaSignature, async (req, res) => {
// //  res.sendStatus(200);

// //  // Existing message-processing logic
// // });

// // Home route
// // app.get("/", (req, res) => {
// //   res.send("WhatsApp Bot Server is Running!");
// // });

// // ===============================
// // WEBHOOK VERIFICATION
// // ===============================

// app.get("/webhook", (req, res) => {
//   console.log("Webhook GET Request Received");
//   console.log("Query:", req.query);

//   const mode = req.query["hub.mode"];
//   const token = req.query["hub.verify_token"];
//   const challenge = req.query["hub.challenge"];

//   const crypto = require("crypto");

// });

// //================================
// // Call Whatsapp Api
// // ===============================

// async function callWhatsAppApi(body) {
//   const url = `https://graph.facebook.com/v26.0/${PHONE_NUMBER_ID}/messages`;

//   const response = await fetch(url, {
//     method: "POST",
//     headers: {
//       Authorization: `Bearer ${ACCESS_TOKEN}`,
//       "Content-Type": "application/json",
//     },
//     body: JSON.stringify(body),
//   });

//   const data = await response.json().catch(() => ({}));

//   if (!response.ok) {
//     throw new Error(
//       `WhatsApp API error ${response.status}: ${JSON.stringify(data)}`,
//     );
//   }

//   return data;
// }

// // ===============================
// // SEND WHATSAPP MESSAGE
// // ===============================

// async function sendWhatsAppMessage(to, message) {
//   try {
//     const data = await callWhatsAppApi({
//       messaging_product: "whatsapp",
//       to,
//       type: "text",
//       text: { body: message },
//     });

//     console.log("WhatsApp Send Response:", data);
//     return data;
//   } catch (error) {
//     console.error("WhatsApp Send Error:", error.message);
//     throw error;
//   }
// }

// // async function sendWhatsAppMessage(to, message) {
// //   const url = `https://graph.facebook.com/v26.0/${PHONE_NUMBER_ID}/messages`;

// //   try {
// //     const response = await fetch(url, {
// //       method: "POST",

// //       headers: {
// //         Authorization: `Bearer ${ACCESS_TOKEN}`,
// //         "Content-Type": "application/json",
// //       },

// //       body: JSON.stringify({
// //         messaging_product: "whatsapp",
// //         to: to,
// //         type: "text",
// //         text: {
// //           body: message,
// //         },
// //       }),
// //     });

// //     const data = await response.json();

// //     console.log("WhatsApp Send Response:");
// //     console.log(JSON.stringify(data, null, 2));

// //     return data;
// //   } catch (error) {
// //     console.error("WhatsApp Send Error:");
// //     console.error(error.message);
// //   }
// // }

// // ===============================
// // SEND CONFIRMATION BUTTONS
// // ===============================

// async function sendConfirmationButtons(to, session) {
//   const url = `https://graph.facebook.com/v26.0/${PHONE_NUMBER_ID}/messages`;

//   const body = {
//     messaging_product: "whatsapp",
//     to,
//     type: "interactive",

//     interactive: {
//       type: "button",

//       body: {
//         text: `📋 कृपया अपनी जानकारी check करें:

// 📚 Service: ${session.service}
// 👤 Name: ${session.name}
// 📍 Address: ${session.address}

// क्या यह जानकारी सही है?`,
//       },

//       action: {
//         buttons: [
//           {
//             type: "reply",
//             reply: {
//               id: "confirm_application",
//               title: "✅ Confirm",
//             },
//           },
//           {
//             type: "reply",
//             reply: {
//               id: "back",
//               title: "⬅️ Back",
//             },
//           },
//           {
//             type: "reply",
//             reply: {
//               id: "main_menu",
//               title: "🏠 Main Menu",
//             },
//           },
//         ],
//       },
//     },
//   };

//  const data = await callWhatsAppApi(body);
//  console.log("Confirmation Buttons Response:", data);
//  return data;
// }

// // ===============================
// // MAIN MENU back button
// // ===============================

// async function sendResponseWithMainMenu(to, message) {
//   const url = `https://graph.facebook.com/v26.0/${PHONE_NUMBER_ID}/messages`;

//   const body = {
//     messaging_product: "whatsapp",
//     to,
//     type: "interactive",
//     interactive: {
//       type: "button",
//       body: { text: message },
//       action: {
//         buttons: [
//           { type: "reply", reply: { id: "main_menu", title: "🏠 Main Menu" } },
//         ],
//       },
//     },
//   };

//   try {
//     const response = await fetch(url, {
//       method: "POST",
//       headers: {
//         Authorization: `Bearer ${ACCESS_TOKEN}`,
//         "Content-Type": "application/json",
//       },
//       body: JSON.stringify(body),
//     });

//     const data = await response.json();
//     console.log("Reply Response:", JSON.stringify(data, null, 2));
//   } catch (error) {
//     console.error("Reply Error:", error.message);
//   }
// }

// // ===============================
// // MAIN MENU - CLICKABLE LIST
// // ===============================

// async function sendMainMenu(to) {
//   const url = `https://graph.facebook.com/v26.0/${PHONE_NUMBER_ID}/messages`;

//   const body = {
//     messaging_product: "whatsapp",
//     to: to,
//     type: "interactive",

//     interactive: {
//       type: "list",

//       header: {
//         type: "text",
//         text: "Dhanlaxmi Computer Academy",
//       },

//       body: {
//         text: "कृपया नीचे से अपनी service चुनें:",
//       },

//       footer: {
//         text: "Dhanlaxmi Computer Academy",
//       },

//       action: {
//         button: "View Services",

//         sections: [
//           {
//             title: "Our Services",

//             rows: [
//               {
//                 id: "about_us",
//                 title: "Direct Contact & join us",
//                 description: "हमसे सीधे संपर्क करें",
//               },
//               {
//                 id: "computer_academy",
//                 title: "Computer acadmy",
//                 description: "Computer courses",
//               },
//               {
//                 id: "mp_online",
//                 title: "MP Online Services",
//                 description: "MP Online की सभी सेवाएँ",
//               },
//             ],
//           },
//         ],
//       },
//     },
//   };

//   try {
//     const response = await fetch(url, {
//       method: "POST",

//       headers: {
//         Authorization: `Bearer ${ACCESS_TOKEN}`,
//         "Content-Type": "application/json",
//       },

//       body: JSON.stringify(body),
//     });

//     // const data = await response.json();

//     // console.log("Main Menu Response:");
//     // console.log(JSON.stringify(data, null, 2));

//     const data = await callWhatsAppApi(body);
//     console.log("Main Menu Response:", data);
//     return data;
//   } catch (error) {
//     console.error("Main Menu Error:");
//     console.error(error.message);
//   }
// }

// // ===============================
// // About Us
// // ===============================

// async function sendAboutUsMenu(to) {
//   const url = `https://graph.facebook.com/v26.0/${PHONE_NUMBER_ID}/messages`;

//   const body = {
//     messaging_product: "whatsapp",
//     to: to,
//     type: "interactive",

//     interactive: {
//       type: "list",

//       header: {
//         type: "text",
//         text: "About Us and Join with us on social media",
//       },

//       body: {
//         text: "कृपया अपनी service चुनें: \n मेन्यू पर जाने के लिए 'menu' type करें।",
//       },

//       footer: {
//         text: "Dhanlaxmi Computer Academy",
//       },

//       action: {
//         button: "view Services",

//         sections: [
//           {
//             title: "About Us & social media",

//             rows: [
//               {
//                 id: "whatsapp_group",
//                 title: "WhatsApp Group",
//                 description: "हमारे WhatsApp Group से जुड़ें",
//               },
//               {
//                 id: "website",
//                 title: "Our Website",
//                 description: "हमारी website देखें",
//               },
//               {
//                 id: "call",
//                 title: "Call Us",
//                 description: "हमसे सीधे संपर्क करें",
//               },
//               {
//                 id: "instagram",
//                 title: "Instagram",
//                 description: "follow on instagram",
//               },
//               {
//                 id: "email",
//                 title: "Email",
//                 description: "Contact us to email",
//               },
//             ],
//           },
//         ],
//       },
//     },
//   };

//   try {
//     const response = await fetch(url, {
//       method: "POST",

//       headers: {
//         Authorization: `Bearer ${ACCESS_TOKEN}`,
//         "Content-Type": "application/json",
//       },

//       body: JSON.stringify(body),
//     });

//     const data = await response.json();

//     console.log("Main Menu Response:");
//     console.log(JSON.stringify(data, null, 2));
//   } catch (error) {
//     console.error("Main Menu Error:");
//     console.error(error.message);
//   }
// }

// // ===============================
// // Computer course
// // ===============================

// async function sendComputerCoursesMenu(to) {
//   const url = `https://graph.facebook.com/v26.0/${PHONE_NUMBER_ID}/messages`;

//   const body = {
//     messaging_product: "whatsapp",
//     to: to,
//     type: "interactive",

//     interactive: {
//       type: "list",

//       header: {
//         type: "text",
//         text: "💻 Computer Courses",
//       },

//       body: {
//         text: "कृपया अपना course चुनें: \n मेन्यू पर जाने के लिए 'menu' type करें।",
//       },

//       footer: {
//         text: "Dhanlaxmi Computer Academy",
//       },

//       action: {
//         button: "View Courses",

//         sections: [
//           {
//             title: "Computer Courses",

//             rows: [
//               {
//                 id: "typing",
//                 title: "Typing",
//                 description: "Typing course services",
//               },
//               {
//                 id: "basic_computer",
//                 title: "Basic Computer",
//                 description: "Basic computer course services",
//               },
//               {
//                 id: "advance_computer",
//                 title: "Advance Computer",
//                 description: "Advance computer course services",
//               },
//               {
//                 id: "pgdca",
//                 title: "PGDCA",
//                 description:
//                   "PGDCA (Post Graduate Diploma in Computer Applications) course services",
//               },
//               {
//                 id: "dca",
//                 title: "DCA",
//                 description:
//                   "DCA (Diploma in Computer Applications) course services",
//               },
//               {
//                 id: "mp_online_work",
//                 title: "MP Online Work",
//                 description: "MP Online work services",
//               },
//               {
//                 id: "ms_office",
//                 title: "MS Office",
//                 description: "MS Office course services",
//               },
//               {
//                 id: "computer_other",
//                 title: "Other Service",
//                 description: "अपनी आवश्यक service लिखें",
//               },
//             ],
//           },
//         ],
//       },
//     },
//   };

//   try {
//     const response = await fetch(url, {
//       method: "POST",

//       headers: {
//         Authorization: `Bearer ${ACCESS_TOKEN}`,
//         "Content-Type": "application/json",
//       },

//       body: JSON.stringify(body),
//     });

//     const data = await response.json();

//     console.log("Computer Courses Menu Response:");
//     console.log(JSON.stringify(data, null, 2));
//   } catch (error) {
//     console.error("Computer Courses Menu Error:");
//     console.error(error.message);
//   }
// }

// // ===============================
// // MP ONLINE Services
// // ===============================

// async function sendMPOnlineMenu(to) {
//   const url = `https://graph.facebook.com/v26.0/${PHONE_NUMBER_ID}/messages`;

//   const body = {
//     messaging_product: "whatsapp",
//     to: to,
//     type: "interactive",

//     interactive: {
//       type: "list",

//       header: {
//         type: "text",
//         text: "💻 MP Online Services",
//       },

//       body: {
//         text: "कृपया अपनी service चुनें:",
//       },

//       footer: {
//         text: "Dhanlaxmi Computer Academy",
//       },

//       action: {
//         button: "View Services",

//         sections: [
//           {
//             title: "MP Online Services",

//             rows: [
//               {
//                 id: "pan_card",
//                 title: "PAN Card",
//                 description: "PAN Card बनवाना / सुधार",
//               },
//               {
//                 id: "ayushman",
//                 title: "Ayushman Card",
//                 description: "Ayushman Card service",
//               },
//               {
//                 id: "samagra",
//                 title: "Samagra ID",
//                 description: "Samagra ID service",
//               },
//               {
//                 id: "income_certificate",
//                 title: "Income Certificate",
//                 description: "Income Certificate",
//               },
//               {
//                 id: "caste_certificate",
//                 title: "Caste Certificate",
//                 description: "Caste Certificate",
//               },
//               {
//                 id: "domicile",
//                 title: "Domicile Certificate",
//                 description: "Domicile Certificate",
//               },
//               {
//                 id: "scholarship",
//                 title: "Scholarship",
//                 description: "Scholarship services",
//               },
//               {
//                 id: "online_forms",
//                 title: "Online Forms",
//                 description: "Online form services",
//               },
//               {
//                 id: "bill_payment",
//                 title: "Bill Payment",
//                 description: "Bill payment service",
//               },
//               {
//                 id: "mp_other",
//                 title: "Other Service",
//                 description: "अपनी आवश्यक service लिखें",
//               },
//             ],
//           },
//         ],
//       },
//     },
//   };

//   try {
//     const response = await fetch(url, {
//       method: "POST",

//       headers: {
//         Authorization: `Bearer ${ACCESS_TOKEN}`,
//         "Content-Type": "application/json",
//       },

//       body: JSON.stringify(body),
//     });

//     const data = await response.json();

//     console.log("MP Online Menu Response:");
//     console.log(JSON.stringify(data, null, 2));
//   } catch (error) {
//     console.error("MP Online Menu Error:");
//     console.error(error.message);
//   }
// }

// const RESPONSES = {
//   // About Us
//   whatsapp_group: `👥 *WhatsApp Group*\n\n
//     हमारे WhatsApp Group से जुड़ें:\n
//     https://chat.whatsapp.com/GLdxiHXE4TcDVDpCFICm38
//     आज ही Dhanlaxmi Computer Academy से जुड़ें।
// 📞 संपर्क करें: *7509795279*`,

//   website: `🌐 *Website*\n\nSorry, website coming soon.
//   आज ही Dhanlaxmi Computer Academy से जुड़ें।
//   📞 संपर्क करें: *7509795279*`,

//   call: `📞 *Contact Us*\n\n+91 7509795279 & 8305137492
//   आज ही Dhanlaxmi Computer Academy से जुड़ें।
//   📞 संपर्क करें: *7509795279*`,

//   instagram: `📸 *Instagram*\n\n
//     https://www.instagram.com/dhanlaxmi_computer_007k?igsi=MW83cXNjZzA2NHB1cg==
//     आज ही Dhanlaxmi Computer Academy से जुड़ें।
// 📞 संपर्क करें: *7509795279*`,

//   email: `📧 *Email*\n\ndhanlaxmimponline@gmail.com
//   आज ही Dhanlaxmi Computer Academy से जुड़ें।
// 📞 संपर्क करें: *7509795279*`,

//   other_service: `📝 कृपया बताएं आपको कौन-सी service चाहिए। \n\n
//     अपनी आवश्यक service का नाम लिखें।
//     आज ही Dhanlaxmi Computer Academy से जुड़ें।
// 📞 संपर्क करें: *7509795279*`,

//   // Computer Courses

//   typing: `⌨️ *Typing Course*\n\n
//     हिंदी और English में तेज़ और सही Typing सीखें।

//     आज ही Dhanlaxmi Computer Academy से जुड़ें।
//     📞 संपर्क करें: *7509795279*`,

//   basic_computer: `💻 *Basic Computer Course*\n\n
//     कंप्यूटर की Basic Knowledge सीखें और कंप्यूटर का सही तरीके से उपयोग करना जानें।
//     Typing, MS Word, MS Excel, Internet और अन्य जरूरी Computer Skills सीखें।.\n\n  आज ही Dhanlaxmi Computer Academy से जुड़ें।
//     📞 संपर्क करें: *7509795279*`,

//   advance_computer: `💻 *Advance Computer Course*\n\n
//     कंप्यूटर की Advanced Knowledge सीखें और अपने Computer Skills को बेहतर बनाएं।
//     Advanced Excel, PowerPoint, Internet, Data Management और अन्य जरूरी Advanced Skills सीखें।
//     \n\n     आज ही Dhanlaxmi Computer Academy से जुड़ें।
//     📞 संपर्क करें: *7509795279*.`,

//   pgdca: `📜 *PGDCA*\n\n
//     PGDCA (Post Graduate Diploma in Computer Applications) का Complete Course सीखें और अपने Computer Skills को Professional Level तक बढ़ाएं।
//     Programming, Database, MS Office, Internet और अन्य जरूरी Computer Applications का ज्ञान प्राप्त करें। \n\n आज ही Dhanlaxmi Computer Academy से जुड़ें।
// 📞 संपर्क करें: *7509795279*.`,

//   dca: `📜 *DCA*\n\n
//      DCA (Diploma in Computer Applications) का Complete Course सीखें और अपने Computer Skills को मजबूत बनाएं।
//     MS Word, MS Excel, PowerPoint, Internet, Typing और अन्य जरूरी Computer Applications का ज्ञान प्राप्त करें।
//     \n\n आज ही Dhanlaxmi Computer Academy से जुड़ें।
// 📞 संपर्क करें: *7509795279*.`,

//   mp_online_work: `🖥️ *MP Online Work Course*\n\n
//      MP Online की विभिन्न Online Services और Digital Services का उपयोग करना सीखें।
//     Online Form, Certificate, Application, Payment और अन्य जरूरी Online Services की जानकारी प्राप्त करें।
//     \n\n आज ही Dhanlaxmi Computer Academy से जुड़ें।
// 📞 संपर्क करें: *7509795279*.`,

//   ms_office: `📑 *MS Office Course*\n\n
//     MS Office के जरूरी Applications को आसान तरीके से सीखें और अपने Computer Skills को बेहतर बनाएं।
//     MS Word, MS Excel, MS PowerPoint, MS Access और अन्य Office Tools का Practical ज्ञान
//     \n\n आज ही Dhanlaxmi Computer Academy से जुड़ें।
// 📞 संपर्क करें: *7509795279*.`,

//   // MP Online Services

//   pan_card: `🪪 *PAN Card*\n\n
//     1. New pan \n
//     2. correction pan card\n
//     pan card se jo bhi related problem ho to contact kre \n *7509795279* `,

//   ayushman: `🏥 *Ayushman Card*\n\n
//     New apply, update or adhik info ya issue ke liye contact kre. \n *7509795279*`,

//   samagra: `🆔 *Samagra ID*\n\n
//     Samagra se related koi bhi issue Contact us \n *7509795279*.`,

//   income_certificate: `📄 *Income Certificate*\n\n
//     immediately apply krway only 200 rupees me more info follow & contact us \n *7509795279*.`,

//   caste_certificate: `📄 *Caste Certificate*\n\n
//     only 750 rupey/- me more info follow & contact us \n *7509795279*`,

//   domicile: `📄 *Domicile Certificate*\n\n
//     immediately apply krway only 200 rupees me more info follow & contact us \n *7509795279*`,

//   scholarship: `🎓 *Scholarship*\n\n
//     scholar form fill krway \n *7509795279*.`,

//   online_forms: `📝 *Online Forms*\n\n
//     Any Government form fill krway \n *7509795279*.`,

//   bill_payment: `💳 *Bill Payment*\n\n
//     https://billing.mpez.co.in/ Check kre \n *7509795279*.`,
// };

// const SERVICE_NAMES = {
//  typing: "Typing",
//  basic_computer: "Basic Computer",
//  advance_computer: "Advance Computer",
//  pgdca: "PGDCA",
//  dca: "DCA",
//  mp_online_work: "MP Online Work",
//  ms_office: "MS Office",

//  pan_card: "PAN Card",
//  ayushman: "Ayushman Card",
//  samagra: "Samagra ID",
//  income_certificate: "Income Certificate",
//  caste_certificate: "Caste Certificate",
//  domicile: "Domicile Certificate",
//  scholarship: "Scholarship",
//  online_forms: "Online Forms",
//  bill_payment: "Bill Payment",
// };

// // ===============================
// // RECEIVE WHATSAPP MESSAGE
// // ===============================

// // Already processed WhatsApp message IDs
// const processedMessages = new Set();

// const userSessions = new Map();

//     // ===============================
//     // SESSION EXPIRY CHECK
//     // ===============================

//     const SESSION_EXPIRY_MS = 30 * 60 * 1000; // 30 minutes

//     function isSessionExpired(session) {
//     if (!session?.updatedAt) return true;
//       return Date.now() - session.updatedAt > SESSION_EXPIRY_MS;
//     }

// // app.post("/webhook", verifyMetaSignature, async (req, res)  => {

// //   console.log("WhatsApp Webhook Data:");
// //   console.log(JSON.stringify(req.body, null, 2));

// //   // Meta ko turant response
// //   res.sendStatus(200);

// //   try {
// //     const entry = req.body.entry?.[0];
// //     const change = entry?.changes?.[0];
// //     const value = change?.value;

// //     if (change?.field !== "messages") {
// //       return;
// //     }

// //     const message = value?.messages?.[0];

// //     // Status events जैसे sent/delivered/read को ignore करें
// //     if (!message) {
// //       console.log("No user message found. Status/event ignored.");
// //       return;
// //     }

// //     // if (status) {
// //     //   console.log("Message Status:", status.status, status.id);
// //     //   // Database mein status update kar sakte hain
// //     // }

// //     // Message ID से duplicate रोकें
// //     const messageId = message.id;

// //     if (processedMessages.has(messageId)) {
// //       console.log("Duplicate message ignored:", messageId);
// //       return;
// //     }

// //     processedMessages.add(messageId);

// //     // Memory को बहुत बड़ा होने से रोकें
// //     if (processedMessages.size > 1000) {
// //       const firstId = processedMessages.values().next().value;
// //       processedMessages.delete(firstId);
// //     }

// //     const from = message.from;

// //     let userMessage = "";

// //     if (message.type === "text") {
// //       let userMessage = "";
// //       let rawUserMessage = "";

// //       if (message.type === "text") {
// //         rawUserMessage = message.text?.body?.trim() || "";
// //         userMessage = rawUserMessage.toLowerCase();
// //       }
// //     } else if (message.type === "interactive") {

// //       if (message.interactive?.type === "list_reply") {
// //         userMessage = message.interactive.list_reply.id;

// //       } else if (message.interactive?.type === "button_reply") {
// //         userMessage = message.interactive.button_reply.id;

// //       } else {
// //         console.log("Unsupported interactive message");
// //         return;
// //       }
// //     } else {
// //       console.log("Message type:", message.type);
// //       return;
// //     }

// //     console.log("User Message:", userMessage);
// //     console.log("From:", from);

// //     // =========================
// //     // GLOBAL MAIN MENU
// //     // =========================

// //     if (
// //       userMessage === "main_menu" ||
// //       ["hi", "hello", "hii", "hey", "menu", "3"].includes(userMessage)
// //     ) {
// //       // पुराना session हटाएँ
// //       userSessions.delete(from);

// //       await sendMainMenu(from);
// //       return;
// //     }

// //     // =========================
// //     // SESSION FLOW - NAME
// //     // =========================

// //     const session = userSessions.get(from);

// //     // Session expiry check
// //     if (session && isSessionExpired(session)) {
// //       userSessions.delete(from);

// //       await sendResponseWithMainMenu(
// //       from,
// //       "⏰ आपका पुराना form session समाप्त हो गया है। कृपया menu से फिर शुरू करें।"
// //       );
// //       return;
// //     }

// //     // =========================
// //     // BACK SYSTEM
// //     // =========================

// //     if (userMessage === "back" || userMessage === "2") {
// //       // Custom Service step पर Back → उसी Category का Menu
// //       if (session?.step === "waiting_for_custom_service") {
// //         const category = session.category;

// //         userSessions.delete(from);

// //         if (category === "computer_academy") {
// //           await sendComputerCoursesMenu(from);
// //         } else if (category === "mp_online") {
// //           await sendMPOnlineMenu(from);
// //         }

// //         return;
// //       }

// //       // Name step पर Back → Computer Academy Menu
// //       if (session?.step === "waiting_for_name") {
// //         const category = session.category;

// //         userSessions.delete(from);

// //         if (category === "computer_academy") {
// //           await sendComputerCoursesMenu(from);
// //         } else if (category === "mp_online") {
// //           await sendMPOnlineMenu(from);
// //         }

// //         return;
// //       }

// //       // Address step पर Back → Name दोबारा पूछें
// //       if (session?.step === "waiting_for_address") {
// //         session.name = "";
// //         session.step = "waiting_for_name";

// //         userSessions.set(from, session);

// //         await sendWhatsAppMessage(from, "👤 कृपया अपना पूरा नाम दोबारा लिखें।");

// //         return;
// //       }

// //       // Confirmation पर Back → Address दोबारा पूछें
// //       if (session?.step === "waiting_for_confirmation") {
// //         session.address = "";
// //         session.step = "waiting_for_address";

// //         userSessions.set(from, session);

// //         await sendWhatsAppMessage(from, "📍 कृपया अपना Address दोबारा लिखें।");

// //         return;
// //       }
// //     }

// //     // =========================
// //     // SESSION FLOW - CUSTOM SERVICE
// //     // =========================

// //     if (session?.step === "waiting_for_custom_service") {
// //       const service = rawUserMessage.trim();

// //       if (service.length < 3) {
// //         await sendWhatsAppMessage(
// //           from,
// //           "❌ कृपया अपनी आवश्यक service का नाम सही तरीके से लिखें।",
// //         );
// //         return;
// //       }

// //       session.service = service;
// //       session.step = "waiting_for_name";
// //       session.updatedAt = Date.now();
// //       userSessions.set(from, session);

// //       await sendWhatsAppMessage(from, "👤 कृपया अपना पूरा नाम लिखें।");
// //       return;
// //     }

// //     //======================
// //     // SESION FLOW - NAME
// //     //======================

// //     if (session?.step === "waiting_for_name") {
// //       const name = rawUserMessage.trim();

// //       if (name.length < 2) {
// //         await sendWhatsAppMessage(
// //           from,
// //           "❌ कृपया कम से कम 2 अक्षरों का सही नाम लिखें।",
// //         );
// //         return;
// //       }

// //       session.name = name;
// //       session.step = "waiting_for_address";
// //       session.updatedAt = Date.now();
// //       userSessions.set(from, session);

// //       await sendWhatsAppMessage(from, "📍 कृपया अपना पूरा Address लिखें।");
// //       return;
// //     }

// //     // =========================
// //     // SESSION FLOW - ADDRESS
// //     // =========================

// //     if (session?.step === "waiting_for_address") {
// //       const address = rawUserMessage.trim();

// //       if (address.length < 10) {
// //         await sendWhatsAppMessage(
// //           from,
// //           "❌ कृपया अपना पूरा और सही Address लिखें (कम से कम 10 अक्षर)।",
// //         );
// //         return;
// //       }

// //       session.address = address;
// //       session.step = "waiting_for_confirmation";
// //       session.updatedAt = Date.now();
// //       userSessions.set(from, session);

// //       await sendConfirmationButtons(from, session);
// //       return;
// //     }

// //     // =========================
// //     // SESSION FLOW - CONFIRM
// //     // =========================

// //     if (
// //       session?.step === "waiting_for_confirmation" &&
// //       ["confirm_application", "confirm", "1"].includes(userMessage)
// //     ) {
// //       try {
// //         const [result] = await db.execute(
// //         `INSERT INTO applications
// //         (whatsapp_number, name, address, category, service, message_id)
// //         VALUES (?, ?, ?, ?, ?, ?)`,
// //         [from,
// //           session.name,
// //           session.address,
// //           session.category,
// //           session.service,
// //           messageId
// //         ]
// //       );

// //         // Database save होने के बाद session हटाएँ
// //         userSessions.delete(from);

// //         await sendResponseWithMainMenu(
// //           from,
// //           `✅ आपकी जानकारी सफलतापूर्वक submit हो गई।

// //           📚 Service: ${session.service}
// //           👤 Name: ${session.name}
// //           📍 Address: ${session.address}

// //           📌 Status: Pending`,
// //         );

// //         return;
// //       } catch (error) {
// //         console.error("❌ DATABASE INSERT ERROR FULL:");
// //         console.error("Message:", error.message);
// //         console.error("Code:", error.code);
// //         console.error("SQL State:", error.sqlState);
// //         console.error("SQL Message:", error.sqlMessage);
// //         console.error(error);

// //         await sendResponseWithMainMenu(
// //           from,
// //           "❌ आपकी जानकारी save नहीं हो सकी। कृपया बाद में दोबारा प्रयास करें।",
// //         );

// //         return;
// //       }
// //     }

// //     // =========================
// //     // MAIN MENU
// //     // =========================

// //     // 👇 YAHAN SE NAYA BLOCK SHURU (purana "let reply;" wala pura hissa yahan se replace hoga)
// //     else if (userMessage === "about_us") {
// //       await sendAboutUsMenu(from);
// //       return;
// //     } else if (userMessage === "computer_academy") {
// //       await sendComputerCoursesMenu(from);
// //       return;
// //     } else if (
// //       [
// //         "typing",
// //         "basic_computer",
// //         "advance_computer",
// //         "pgdca",
// //         "dca",
// //         "mp_online_work",
// //         "ms_office",
// //       ].includes(userMessage)
// //     ) {
// //       userSessions.set(from, {
// //         category: "computer_academy",
// //         service: SERVICE_NAMES[userMessage],
// //         step: "waiting_for_name",
// //       });

// //       await sendWhatsAppMessage(from, "📝 कृपया अपना पूरा नाम लिखें।");

// //       return;
// //     } else if (userMessage === "computer_other") {
// //       userSessions.set(from, {
// //         category: "computer_academy",
// //         service: "",
// //         step: "waiting_for_custom_service",
// //       });

// //       await sendWhatsAppMessage(
// //         from,
// //         "✍️ कृपया नीचे लिखकर बताएं कि आपको कौन-सी Computer Academy service चाहिए।",
// //       );

// //       return;
// //     } else if (userMessage === "mp_online") {
// //       await sendMPOnlineMenu(from);
// //       return;
// //     }

// //     //  MP ONLINE OTHER यहीं
// //     else if (userMessage === "mp_other") {
// //       userSessions.set(from, {
// //         category: "mp_online",
// //         service: "",
// //         step: "waiting_for_custom_service",
// //       });

// //       await sendWhatsAppMessage(
// //         from,
// //         "✍️ कृपया नीचे लिखकर बताएं कि आपको कौन-सी MP Online service चाहिए।",
// //       );

// //       return;

// //       // 👇 MP ONLINE NORMAL SERVICES
// //     } else if (
// //       [
// //         "pan_card",
// //         "ayushman",
// //         "samagra",
// //         "income_certificate",
// //         "caste_certificate",
// //         "domicile",
// //         "scholarship",
// //         "online_forms",
// //         "bill_payment",
// //       ].includes(userMessage)
// //     ) {
// //       userSessions.set(from, {
// //         category: "mp_online",
// //         service: SERVICE_NAMES[userMessage],
// //         step: "waiting_for_name",
// //       });

// //       await sendWhatsAppMessage(from, "📝 कृपया अपना पूरा नाम लिखें।");

// //       return;
// //     } else if (RESPONSES[userMessage]) {
// //       await sendResponseWithMainMenu(from, RESPONSES[userMessage]);
// //       return;
// //     } else {
// //       await sendResponseWithMainMenu(
// //         from,
// //         "❌ यह option उपलब्ध नहीं है।\n\nMain Menu के लिए नीचे बटन दबाएं।",
// //       );
// //       return;
// //     }

// //     // YAHAN TAK NAYA BLOCK KHATAM
// //   } catch (error) {
// //     console.error("Webhook Processing Error:");
// //     console.error(error);
// //   }
// // });

// app.post("/webhook", verifyMetaSignature, async (req, res) => {
//  console.log("Webhook POST Request Received");
//  console.log("Body:", JSON.stringify(req.body, null, 2));

//  try {
//  const body = req.body;

//  if (body.object === "whatsapp_business_account") {
//  for (const entry of body.entry) {
//  const value = entry.changes?.[0]?.value;

//  if (!value) continue;

//  const messages = value.messages;
//  const statuses = value.statuses;

//  // Status updates handle karein
//  if (statuses) {
//  for (const status of statuses) {
//  console.log("Message Status:", status.status, status.id);
//  // Database mein status update logic yahan add kar sakte hain
//  }
//  }

//  // Messages handle karein
//  if (messages) {
//  for (const message of messages) {
//  const from = message.from;
//  const messageId = message.id;
//  const timestamp = message.timestamp;

//  // Duplicate message check
//  if (processedMessages.has(messageId)) {
//  console.log("Duplicate message ignored:", messageId);
//  continue;
//  }

//  processedMessages.add(messageId);

//  // Session expiry check
//  const session = userSessions.get(from);
//  if (session && isSessionExpired(session)) {
//  userSessions.delete(from);
//  await sendResponseWithMainMenu(
//  from,
//  "⏰ आपका पुराना form session समाप्त हो गया है। कृपया menu से फिर शुरू करें।"
//  );
//  continue;
//  }

// let userMessage = "";
// let rawUserMessage = "";

// if (message.type === "text") {
//  rawUserMessage = message.text?.body?.trim() || "";
//  userMessage = rawUserMessage.toLowerCase();

// } else if (message.type === "interactive") {
//  if (message.interactive?.type === "list_reply") {
//  userMessage = message.interactive.list_reply.id;

//  } else if (message.interactive?.type === "button_reply") {
//  userMessage = message.interactive.button_reply.id;

//  } else {
//  console.log("Unsupported interactive message");
//  return;
//  }

// } else {
//  console.log("Unsupported message type:", message.type);
//  return;
// }

//  // ===============================
//  // MESSAGE HANDLING LOGIC
//  // ===============================

//  // Main menu / greetings
//  if (
//  userMessage === "main_menu" ||
//  ["hi", "hello", "hii", "hey", "menu", "3"].includes(userMessage)
//  ) {
//  userSessions.delete(from);
//  await sendMainMenu(from);
//  continue;
//  }

//  // Confirm application
//  if (userMessage === "confirm_application") {
//  if (!session?.name || !session?.address || !session?.service) {
//  userSessions.delete(from);

//  await sendResponseWithMainMenu(
//  from,
//  "❌ जानकारी अधूरी है। कृपया Menu से दोबारा शुरू करें।"
//  );
//  continue;
//  }

//  try {
//  await db.execute(
//  `INSERT INTO applications
//  (whatsapp_number, name, address, category, service, message_id)
//  VALUES (?, ?, ?, ?, ?, ?)`,
//  [
//  from,
//  session.name,
//  session.address,
//  session.category,
//  session.service,
//  messageId,
//  ]
//  );

//  console.log("Application inserted successfully");

//  userSessions.delete(from);

//  await sendResponseWithMainMenu(
//  from,
//  "✅ आपका आवेदन सफलतापूर्वक जमा हो गया है। हम जल्द ही आपसे संपर्क करेंगे।"
//  );
//  } catch (error) {
//  console.error("Database Insert Error:", error);

//  await sendResponseWithMainMenu(
//  from,
//  "❌ सर्वर त्रुटि। कृपया कुछ देर बाद पुनः प्रयास करें।"
//  );
//  }

//  continue;
//  }

//  // Back button
//  if (userMessage === "back") {
//  if (session?.step === "waiting_for_address") {
//  session.step = "waiting_for_name";
//  session.updatedAt = Date.now();
//  userSessions.set(from, session);

//  await sendWhatsAppMessage(from, "📝 कृपया अपना पूरा नाम लिखें।");
//  continue;
//  }

//  if (session?.step === "waiting_for_name") {
//  userSessions.delete(from);

//  if (session?.category === "mp_online") {
//  await sendMPOnlineMenu(from);
//  } else if (session?.category === "computer_academy") {
//  await sendComputerCoursesMenu(from);
//  } else {
//  await sendMainMenu(from);
//  }
//  continue;
//  }

//  continue;
//  }

//  // Main menu button
//  if (userMessage === "main_menu") {
//  userSessions.delete(from);
//  await sendMainMenu(from);
//  continue;
//  }

//  // About us
//  if (userMessage === "about_us") {
//  await sendAboutUsMenu(from);
//  continue;
//  }

//  // Computer academy
//  if (userMessage === "computer_academy") {
//  userSessions.set(from, {
//  category: "computer_academy",
//  step: "waiting_for_selection",
//  updatedAt: Date.now(),
//  });

//  await sendComputerCoursesMenu(from);
//  continue;
//  }

//  // MP Online
//  if (userMessage === "mp_online") {
//  userSessions.set(from, {
//  category: "mp_online",
//  step: "waiting_for_selection",
//  updatedAt: Date.now(),
//  });

//  await sendMPOnlineMenu(from);
//  continue;
//  }

//  // MP Other (custom service)
//  if (userMessage === "mp_other") {
//  userSessions.set(from, {
//  category: "mp_online",
//  service: "",
//  step: "waiting_for_custom_service",
//  updatedAt: Date.now(),
//  });

//  await sendWhatsAppMessage(
//  from,
//  "✍️ कृपया नीचे लिखकर बताएं कि आपको कौन-सी MP Online service चाहिए।"
//  );
//  continue;
//  }

//  // MP Online services
//  if (
//  [
//  "pan_card",
//  "ayushman",
//  "samagra",
//  "income_certificate",
//  "caste_certificate",
//  "domicile",
//  "scholarship",
//  "online_forms",
//  "bill_payment",
//  ].includes(userMessage)
//  ) {
//  userSessions.set(from, {
//  category: "mp_online",
//  service: SERVICE_NAMES[userMessage],
//  step: "waiting_for_name",
//  createdAt: Date.now(),
//  updatedAt: Date.now(),
//  });

//  await sendWhatsAppMessage(from, "📝 कृपया अपना पूरा नाम लिखें।");
//  continue;
//  }

//  // Computer courses
//  if (
//  [
//  "typing",
//  "basic_computer",
//  "advance_computer",
//  "pgdca",
//  "dca",
//  "mp_online_work",
//  "ms_office",
//  ].includes(userMessage)
//  ) {
//  const courseInfo = COURSE_RESPONSES[userMessage];

//  if (courseInfo) {
//  await sendWhatsAppMessage(from, courseInfo);

//  userSessions.set(from, {
//  category: "computer_academy",
//  service: SERVICE_NAMES[userMessage],
//  step: "waiting_for_name",
//  updatedAt: Date.now(),
//  });

//  await sendWhatsAppMessage(
//  from,
//  "📝 कृपया अपना पूरा नाम लिखें।"
//  );
//  continue;
//  }
//  }

//  // Computer other
//  if (userMessage === "computer_other") {
//  userSessions.set(from, {
//  category: "computer_academy",
//  service: "",
//  step: "waiting_for_custom_service",
//  createdAt: Date.now(),
//  updatedAt: Date.now(),
//  });

//  await sendWhatsAppMessage(
//  from,
//  "✍️ कृपया नीचे लिखकर बताएं कि आपको कौन-सा computer course चाहिए।"
//  );
//  return;
//  }

//  if (userMessage === "mp_other") {
//  userSessions.set(from, {
//  category: "mp_online",
//  service: "",
//  step: "waiting_for_custom_service",
//  createdAt: Date.now(),
//  updatedAt: Date.now(),
//  });

//  await sendWhatsAppMessage(
//  from,
//  "✍️ कृपया नीचे लिखकर बताएं कि आपको कौन-सी MP Online service चाहिए।",
//  );

//  return;
// }

//  // About us sub-menus
//  if (
//  [
//  "whatsapp_group",
//  "website",
//  "call",
//  "instagram",
//  "email",
//  ].includes(userMessage)
//  ) {
//  const response = ABOUT_RESPONSES[userMessage];

//  if (response) {
//  await sendWhatsAppMessage(from, response);
//  continue;
//  }
//  }

//  // Session-based flows
//  if (session?.step === "waiting_for_custom_service") {
//  const service = rawUserMessage.trim();

//  if (service.length < 3) {
//  await sendWhatsAppMessage(
//  from,
//  "❌ कृपया अपनी आवश्यक service का नाम सही तरीके से लिखें।"
//  );
//  continue;
//  }

//  session.service = service;
//  session.step = "waiting_for_name";
//  session.updatedAt = Date.now();
//  userSessions.set(from, session);

//  await sendWhatsAppMessage(from, "👤 कृपया अपना पूरा नाम लिखें।");
//  continue;
//  }

//  if (session?.step === "waiting_for_name") {
//  const name = rawUserMessage.trim();

//  if (name.length < 2) {
//  await sendWhatsAppMessage(
//  from,
//  "❌ कृपया कम से कम 2 अक्षरों का सही नाम लिखें।"
//  );
//  continue;
//  }

//  session.name = name;
//  session.step = "waiting_for_address";
//  session.updatedAt = Date.now();
//  userSessions.set(from, session);

//  await sendWhatsAppMessage(from, "📍 कृपया अपना पूरा Address लिखें।");
//  continue;
//  }

//  if (session?.step === "waiting_for_address") {
//  const address = rawUserMessage.trim();

//  if (address.length < 10) {
//  await sendWhatsAppMessage(
//  from,
//  "❌ कृपया अपना पूरा और सही Address लिखें (कम से कम 10 अक्षर)।"
//  );
//  continue;
//  }

//  session.address = address;
//  session.step = "waiting_for_confirmation";
//  session.updatedAt = Date.now();
//  userSessions.set(from, session);

//  await sendConfirmationButtons(from, session);
//  continue;
//  }

//  // Default response
//  await sendResponseWithMainMenu(
//  from,
//  "❓ मैं समझ नहीं पाया। कृपया menu से अपनी service चुनें या 'menu' type करें।"
//  );
//  }
//  }
//  }

//  res.sendStatus(200);
//  } else {
//  res.sendStatus(404);
//  }
//  } catch (error) {
//  console.error("Webhook Error:", error);
//  res.sendStatus(500);
//  }
// });

// // ===============================
// // DATABASE CONNECTION TEST
// // ===============================

// async function testDatabaseConnection() {
//   try {
//     const connection = await db.getConnection();

//     console.log("MySQL Database Connected Successfully!");

//     connection.release();
//   } catch (error) {
//     console.error("MySQL Database Connection Failed:");
//     console.error(error.message);
//   }
// }

// testDatabaseConnection();

// // ===============================
// // START SERVER
// // ===============================

// console.log("ABOUT TO START SERVER");

// app.listen(PORT, "0.0.0.0", () => {
//   console.log(`Server running on port ${PORT}`);
// });
