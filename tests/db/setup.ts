import { config } from "dotenv";

config({ path: ".env.local" });

const required = ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"];
const missing = required.filter((k) => !process.env[k]);
if (!process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY && !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
  missing.push("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
}

if (missing.length) {
  throw new Error(
    `Database tests need ${missing.join(", ")} in .env.local. ` +
      "They run against your Supabase project and create/delete temporary test users.",
  );
}
