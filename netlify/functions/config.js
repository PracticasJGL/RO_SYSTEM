const { json } = require('./_shared/auth');

// Solo se exponen valores que ya son públicos por diseño (la clave
// "publishable" está hecha para usarse en el navegador). La clave secreta
// jamás pasa por aquí.
exports.handler = async () => {
  return json(200, {
    supabaseUrl: process.env.SUPABASE_URL,
    supabasePublishableKey: process.env.SUPABASE_PUBLISHABLE_KEY,
    hotelName: process.env.HOTEL_NAME || 'Hotel'
  });
};
