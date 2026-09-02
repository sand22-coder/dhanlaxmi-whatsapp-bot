require("dotenv").config();

const bcrypt = require("bcryptjs");
const db = require("./db");

async function createFirstAdmin() {
  try {
    const username = "admin";
    const password = "अपना-password-यहाँ-लिखो";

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
          console.error("ADMIN CREATE ERROR:", error.message);
          process.exit(1);
        }

        console.log(
          "First admin created successfully!"
        );

        console.log(
          "Admin ID:",
          result.insertId
        );

        process.exit(0);
      }
    );

  } catch (error) {
    console.error(
      "ERROR:",
      error.message
    );

    process.exit(1);
  }
}

createFirstAdmin();