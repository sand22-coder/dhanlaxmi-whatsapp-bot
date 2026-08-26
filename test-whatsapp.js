require("dotenv").config();

const ACCESS_TOKEN = process.env.WHATSAPP_ACCESS_TOKEN;
const PHONE_NUMBER_ID = process.env.PHONE_NUMBER_ID;

async function testWhatsAppAPI() {
    try {
        const url = `https://graph.facebook.com/v26.0/${PHONE_NUMBER_ID}?fields=id,display_phone_number,verified_name`;

        const response = await fetch(url, {
            headers: {
                Authorization: `Bearer ${ACCESS_TOKEN}`
            }
        });

        const data = await response.json();

        console.log("WhatsApp API Response:");
        console.log(JSON.stringify(data, null, 2));

    } catch (error) {
        console.error("API Test Error:", error.message);
    }
}

testWhatsAppAPI();