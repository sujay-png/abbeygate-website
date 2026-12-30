/** Where this panel is hosted. WooCommerce sends new orders here, so it must be the public address. */
export const ADMIN_URL = (process.env.ADMIN_URL || "https://admin.abbeygate-business.com").replace(/\/+$/, "");
